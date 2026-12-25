package com.example.escrow.web;

import com.example.escrow.payment.RazorpayProperties;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.service.PaymentService;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payments/razorpay")
public class PaymentController {

    public record Config(boolean enabled, String keyId, boolean testMode) {
    }

    public record OrderRequest(@NotNull(message = "milestoneId is required") Long milestoneId) {
    }

    public record VerifyRequest(
            @NotBlank(message = "razorpay_order_id is required") @JsonProperty("razorpay_order_id") String orderId,
            @NotBlank(message = "razorpay_payment_id is required") @JsonProperty("razorpay_payment_id") String paymentId,
            @NotBlank(message = "razorpay_signature is required") @JsonProperty("razorpay_signature") String signature) {
    }

    private final PaymentService paymentService;
    private final RazorpayProperties properties;

    public PaymentController(PaymentService paymentService, RazorpayProperties properties) {
        this.paymentService = paymentService;
        this.properties = properties;
    }

    @GetMapping("/config")
    public Config config() {
        boolean enabled = properties.enabled();
        return new Config(enabled, enabled ? properties.keyId() : null,
                enabled && properties.mode() == RazorpayProperties.Mode.TEST);
    }

    @PostMapping("/order")
    public PaymentService.Order order(@Valid @RequestBody OrderRequest req,
                                      @RequestHeader(value = "Idempotency-Key", required = false) String idemKey,
                                      HttpServletRequest request) {
        return paymentService.createOrder(currentUserId(request), req.milestoneId(), idemKey);
    }

    @PostMapping("/verify")
    public ResponseEntity<PaymentService.Outcome> verify(@Valid @RequestBody VerifyRequest req,
                                                         HttpServletRequest request) {
        PaymentService.Outcome outcome = paymentService.verify(
                currentUserId(request), req.orderId(), req.paymentId(), req.signature());
        return ResponseEntity.status("PENDING_CAPTURE".equals(outcome.status()) ? 202 : 200).body(outcome);
    }

    private long currentUserId(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        return (Long) session.getAttribute(SessionConstants.USER_ID);
    }
}
