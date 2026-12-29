package com.example.escrow.service;

import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.Milestone;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.idempotency.IdempotencyStore;
import com.example.escrow.ledger.MilestoneDao;
import com.example.escrow.payment.PaymentOrderDao;
import com.example.escrow.payment.PaymentOrderDao.PaymentOrder;
import com.example.escrow.payment.RazorpayClient;
import com.example.escrow.payment.RazorpayProperties;
import com.example.escrow.payment.RazorpaySignature;
import com.example.escrow.web.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.UUID;

/**
 * Razorpay funding. Deliberately not transactional: it talks to Razorpay between short database
 * writes, and {@link EscrowService#fundFromGateway} does the one step that moves money.
 */
@Service
public class PaymentService {

    /** Razorpay's smallest order: ₹1. */
    private static final long MIN_ORDER_PAISE = 100;

    public record Order(String orderId, long amountPaise, String currency, String keyId,
                        long milestoneId, boolean testMode) {
    }

    /** {@code status}: FUNDED, PENDING_CAPTURE, REFUND_PENDING or REFUNDED. */
    public record Outcome(String status, long milestoneId) {
    }

    private static final Logger log = LoggerFactory.getLogger(PaymentService.class);

    private final RazorpayProperties properties;
    private final RazorpayClient client;
    private final PaymentOrderDao orders;
    private final MilestoneDao milestoneDao;
    private final EscrowService escrowService;
    private final ObjectMapper objectMapper;

    public PaymentService(RazorpayProperties properties, RazorpayClient client, PaymentOrderDao orders,
                          MilestoneDao milestoneDao, EscrowService escrowService, ObjectMapper objectMapper) {
        this.properties = properties;
        this.client = client;
        this.orders = orders;
        this.milestoneDao = milestoneDao;
        this.escrowService = escrowService;
        this.objectMapper = objectMapper;
    }

    public Order createOrder(long userId, long milestoneId, String rawIdemKey) {
        requireEnabled();
        String idemKey = IdempotencyStore.requireValidKey(rawIdemKey);

        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.findMilestoneById(milestoneId);
        if (milestoneDao.findContractClientId(contractId) != userId) {
            throw ApiException.forbidden("FORBIDDEN", "Only the contract client can fund this milestone");
        }
        ContractStatus contractStatus = milestoneDao.findContractStatus(contractId);
        if (contractStatus != ContractStatus.ACTIVE || milestone.status() != MilestoneStatus.PENDING_FUNDING) {
            throw ApiException.conflict("INVALID_TRANSITION", "This milestone is not waiting for funding");
        }
        if (milestone.amountPaise() < MIN_ORDER_PAISE) {
            throw ApiException.unprocessable("AMOUNT_TOO_SMALL", "The payment gateway needs at least ₹1");
        }

        if (milestone.amountPaise() > Milestone.MAX_AMOUNT_PAISE) {
            throw ApiException.unprocessable("INVALID_AMOUNT", Milestone.MAX_AMOUNT_MESSAGE);
        }

        RazorpayProperties.Mode mode = properties.mode();
        PaymentOrder row = orders.findByKey(userId, idemKey).orElse(null);
        if (row != null) {
            if (row.milestoneId() != milestoneId) {
                throw ApiException.unprocessable("IDEMPOTENCY_CONFLICT",
                        "Idempotency key reused with a different request");
            }
            if ("CREATED".equals(row.status())) {
                return toOrder(row);
            }
            if (!orders.retry(row.id())) {
                throw inProgress();
            }
        } else {
            PaymentOrder open = orders.findOpen(milestoneId, userId, milestone.amountPaise(), mode).orElse(null);
            if (open != null) {
                return toOrder(open);
            }
            try {
                // 35 characters: Razorpay allows 40 and rejects a receipt it has seen before.
                orders.insert(milestoneId, userId, idemKey, milestone.amountPaise(), mode,
                        "po_" + UUID.randomUUID().toString().replace("-", ""));
            } catch (DuplicateKeyException e) {
                throw inProgress();
            }
            row = orders.findByKey(userId, idemKey).orElseThrow();
        }

        String razorpayOrderId;
        try {
            razorpayOrderId = client.createOrder(row.amountPaise(), row.receipt(),
                    Map.of("milestone_id", String.valueOf(milestoneId)));
        } catch (RuntimeException e) {
            orders.markFailed(row.id());
            throw e;
        }
        orders.markCreated(row.id(), razorpayOrderId);
        return toOrder(orders.findById(row.id()).orElseThrow());
    }

    /** Checkout's success callback. The signature proves who paid; the fetch proves the money arrived. */
    public Outcome verify(long userId, String razorpayOrderId, String paymentId, String signature) {
        requireEnabled();
        PaymentOrder order = orders.findByRazorpayOrderId(razorpayOrderId)
                .filter(o -> o.clientId() == userId)
                .orElseThrow(() -> ApiException.notFound("ORDER_NOT_FOUND", "Payment order not found"));
        byte[] signed = (order.razorpayOrderId() + "|" + paymentId).getBytes(StandardCharsets.UTF_8);
        if (!RazorpaySignature.matches(signed, properties.keySecret(), signature)) {
            throw ApiException.unprocessable("SIGNATURE_INVALID", "The payment could not be verified");
        }

        RazorpayClient.Payment payment = client.fetchPayment(paymentId);
        if (!matches(order, payment)) {
            throw ApiException.unprocessable("PAYMENT_MISMATCH", "The payment does not match this order");
        }
        return switch (payment.status()) {
            case "captured" -> settle(order, payment.id());
            case "authorized" -> new Outcome("PENDING_CAPTURE", order.milestoneId());
            case "refunded" -> {
                orders.markRefunded(payment.id());
                yield new Outcome("REFUNDED", order.milestoneId());
            }
            default -> throw ApiException.conflict("PAYMENT_NOT_CAPTURED", "The payment has not gone through");
        };
    }

    /** A delivery from Razorpay. Throwing makes Razorpay send it again, so only unfinished work throws. */
    public void handleWebhook(byte[] body, String signature, String eventId) {
        requireEnabled();
        if (body == null || !RazorpaySignature.matches(body, properties.webhookSecret(), signature)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "SIGNATURE_INVALID", "Invalid webhook signature");
        }
        boolean hasEventId = eventId != null && !eventId.isBlank() && eventId.length() <= 64;
        if (hasEventId && orders.webhookEventSeen(eventId)) {
            return;
        }

        JsonNode json;
        try {
            json = objectMapper.readTree(body);
        } catch (IOException e) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_JSON", "Malformed JSON request body");
        }
        String event = json.path("event").asText("");
        switch (event) {
            case "payment.captured", "order.paid" -> onCaptured(json.path("payload").path("payment").path("entity"));
            case "payment.failed" -> {
                JsonNode entity = json.path("payload").path("payment").path("entity");
                orders.findByRazorpayOrderId(entity.path("order_id").asText(""))
                        .ifPresent(o -> orders.recordError(o.id(),
                                entity.path("error_description").asText("Payment failed")));
            }
            case "refund.processed" -> orders.markRefunded(
                    json.path("payload").path("refund").path("entity").path("payment_id").asText(""));
            default -> log.debug("Ignoring Razorpay event {}", event);
        }
        if (hasEventId) {
            orders.recordWebhookEvent(eventId, event.length() > 60 ? event.substring(0, 60) : event);
        }
    }

    private void onCaptured(JsonNode entity) {
        RazorpayClient.Payment payment = RazorpayClient.Payment.from(entity);
        PaymentOrder order = orders.findByRazorpayOrderId(payment.orderId()).orElse(null);
        if (order == null) {
            // Another environment sharing the Razorpay account. A retry would not help.
            log.info("Razorpay webhook for an order this database does not have: {}", payment.orderId());
            return;
        }
        if (!matches(order, payment) || !"captured".equals(payment.status())) {
            log.error("Razorpay payment {} does not match order {}; not funding", payment.id(), order.id());
            return;
        }
        settle(order, payment.id());
    }

    /** Safe to repeat: the ledger step locks the order, and a refund first asks Razorpay what happened. */
    private Outcome settle(PaymentOrder order, String paymentId) {
        String status = escrowService.fundFromGateway(order.id(), paymentId);
        if ("REFUND_PENDING".equals(status)) {
            if (!"refunded".equals(client.fetchPayment(paymentId).status())) {
                client.refund(paymentId, order.amountPaise());
            }
            orders.markRefunded(paymentId);
            status = "REFUNDED";
        }
        return new Outcome("PAID".equals(status) ? "FUNDED" : status, order.milestoneId());
    }

    private static boolean matches(PaymentOrder order, RazorpayClient.Payment payment) {
        return order.razorpayOrderId().equals(payment.orderId())
                && order.amountPaise() == payment.amountPaise()
                && "INR".equals(payment.currency())
                && !payment.id().isEmpty();
    }

    private Order toOrder(PaymentOrder row) {
        return new Order(row.razorpayOrderId(), row.amountPaise(), "INR", properties.keyId(),
                row.milestoneId(), properties.mode() == RazorpayProperties.Mode.TEST);
    }

    private void requireEnabled() {
        if (!properties.enabled()) {
            throw ApiException.notFound("PAYMENTS_DISABLED", "Online payments are not switched on");
        }
    }

    private static ApiException inProgress() {
        return ApiException.conflict("IDEMPOTENCY_IN_PROGRESS",
                "Request with this Idempotency-Key is still in progress");
    }
}
