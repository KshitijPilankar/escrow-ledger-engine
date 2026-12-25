package com.example.escrow;

import com.example.escrow.payment.RazorpayProperties;
import com.example.escrow.payment.RazorpaySignature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Razorpay funding against a local stand-in for Razorpay's REST API. No network, no real keys. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class RazorpayPaymentIntegrationTest {

    private static final String KEY_SECRET = "stub-key-secret";
    private static final String WEBHOOK_SECRET = "stub-webhook-secret";

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final AtomicInteger IDS = new AtomicInteger();
    private static final Map<String, Map<String, Object>> PAYMENTS = new ConcurrentHashMap<>();
    private static final List<String> REFUNDS = new CopyOnWriteArrayList<>();
    private static final HttpServer STUB = startStub();

    @DynamicPropertySource
    static void razorpay(DynamicPropertyRegistry registry) {
        registry.add("escrow.razorpay.key-id", () -> "rzp_test_stub");
        registry.add("escrow.razorpay.key-secret", () -> KEY_SECRET);
        registry.add("escrow.razorpay.webhook-secret", () -> WEBHOOK_SECRET);
        registry.add("escrow.razorpay.api-base-url", () -> "http://127.0.0.1:" + STUB.getAddress().getPort() + "/v1");
    }

    @AfterAll
    static void stop() {
        STUB.stop(0);
    }

    @Autowired
    private TestRestTemplate rest;

    @Autowired
    private JdbcTemplate jdbc;

    private record User(String email, HttpHeaders headers) {
    }

    private record Deal(User client, User freelancer, long milestoneId) {
    }

    @Test
    void orderThenVerifyLocksFundsOnce() {
        Deal deal = deal(100); // ₹1, Razorpay's minimum
        String key = UUID.randomUUID().toString();

        JsonNode order = createOrder(deal, key).getBody();
        assertThat(order.path("amountPaise").asLong()).isEqualTo(100);
        assertThat(order.path("keyId").asText()).isEqualTo("rzp_test_stub");
        assertThat(order.path("testMode").asBoolean()).isTrue();
        String orderId = order.path("orderId").asText();
        // Same key, and a fresh key while the order is open, both return the same order
        assertThat(createOrder(deal, key).getBody().path("orderId").asText()).isEqualTo(orderId);
        assertThat(createOrder(deal, UUID.randomUUID().toString()).getBody().path("orderId").asText())
                .isEqualTo(orderId);
        assertThat(fundCount(deal)).isZero();

        String paymentId = pay(orderId, 100, "captured");
        ResponseEntity<JsonNode> first = verify(deal, orderId, paymentId);
        ResponseEntity<JsonNode> again = verify(deal, orderId, paymentId);

        assertThat(first.getStatusCode().value()).isEqualTo(200);
        assertThat(first.getBody().path("status").asText()).isEqualTo("FUNDED");
        assertThat(again.getBody().path("status").asText()).isEqualTo("FUNDED");
        assertFundedOnce(deal, 100);
    }

    @Test
    void verifyRejectsBadSignatureOtherUsersAndUncapturedPayments() {
        Deal deal = deal(5_000);
        String orderId = createOrder(deal, UUID.randomUUID().toString()).getBody().path("orderId").asText();
        String paymentId = pay(orderId, 5_000, "authorized");

        ResponseEntity<JsonNode> forged = post("/api/payments/razorpay/verify", Map.of(
                "razorpay_order_id", orderId, "razorpay_payment_id", paymentId,
                "razorpay_signature", "0".repeat(64)), deal.client().headers());
        assertThat(forged.getStatusCode().value()).isEqualTo(422);
        assertThat(forged.getBody().path("code").asText()).isEqualTo("SIGNATURE_INVALID");

        Deal stranger = deal(5_000);
        assertThat(verify(stranger, orderId, paymentId).getStatusCode().value()).isEqualTo(404);

        ResponseEntity<JsonNode> pending = verify(deal, orderId, paymentId);
        assertThat(pending.getStatusCode().value()).isEqualTo(202);
        assertThat(pending.getBody().path("status").asText()).isEqualTo("PENDING_CAPTURE");

        String cheaper = pay(orderId, 100, "captured");
        assertThat(verify(deal, orderId, cheaper).getBody().path("code").asText()).isEqualTo("PAYMENT_MISMATCH");
        assertThat(fundCount(deal)).isZero();
    }

    @Test
    void webhookFundsWhenTheBrowserNeverReturns() {
        Deal deal = deal(75_000);
        String orderId = createOrder(deal, UUID.randomUUID().toString()).getBody().path("orderId").asText();
        String paymentId = pay(orderId, 75_000, "captured");
        String body = event("payment.captured", paymentId);
        String eventId = "evt_" + UUID.randomUUID();

        assertThat(webhook(body, sign(body), eventId)).isEqualTo(200);
        assertThat(webhook(body, sign(body), eventId)).isEqualTo(200);
        // The second event type for the same payment, then the browser's late callback
        String paid = event("order.paid", paymentId);
        assertThat(webhook(paid, sign(paid), "evt_" + UUID.randomUUID())).isEqualTo(200);
        assertThat(verify(deal, orderId, paymentId).getBody().path("status").asText()).isEqualTo("FUNDED");

        assertFundedOnce(deal, 75_000);
    }

    @Test
    void verifyAndWebhookRacingFundOnce() throws Exception {
        Deal deal = deal(30_000);
        String orderId = createOrder(deal, UUID.randomUUID().toString()).getBody().path("orderId").asText();
        String paymentId = pay(orderId, 30_000, "captured");
        String body = event("payment.captured", paymentId);

        ExecutorService pool = Executors.newFixedThreadPool(8);
        try {
            List<Future<Integer>> results = new ArrayList<>();
            for (int i = 0; i < 8; i++) {
                int n = i;
                results.add(pool.submit(() -> n % 2 == 0
                        ? verify(deal, orderId, paymentId).getStatusCode().value()
                        : webhook(body, sign(body), "evt_" + UUID.randomUUID())));
            }
            for (Future<Integer> result : results) {
                assertThat(result.get()).isEqualTo(200);
            }
        } finally {
            pool.shutdownNow();
        }
        assertFundedOnce(deal, 30_000);
        assertThat(REFUNDS).doesNotContain(paymentId);
    }

    @Test
    void paymentForACancelledMilestoneIsRefundedAndNeverEntersTheLedger() {
        Deal deal = deal(20_000);
        String orderId = createOrder(deal, UUID.randomUUID().toString()).getBody().path("orderId").asText();
        HttpHeaders cancel = withKey(deal.client().headers(), UUID.randomUUID().toString());
        assertThat(rest.exchange("/api/milestones/" + deal.milestoneId() + "/cancel", HttpMethod.POST,
                new HttpEntity<>("{}", cancel), String.class).getStatusCode().value()).isEqualTo(200);

        String paymentId = pay(orderId, 20_000, "captured");
        String body = event("payment.captured", paymentId);
        assertThat(webhook(body, sign(body), "evt_" + UUID.randomUUID())).isEqualTo(200);
        assertThat(webhook(body, sign(body), "evt_" + UUID.randomUUID())).isEqualTo(200);

        assertThat(fundCount(deal)).isZero();
        assertThat(REFUNDS.stream().filter(paymentId::equals)).hasSize(1);
        assertThat(orderStatus(orderId)).isEqualTo("REFUNDED");
    }

    @Test
    void failedPaymentLeavesTheOrderOpenForAnotherTry() {
        Deal deal = deal(10_000);
        String orderId = createOrder(deal, UUID.randomUUID().toString()).getBody().path("orderId").asText();
        String failed = pay(orderId, 10_000, "failed");
        String body = event("payment.failed", failed);
        assertThat(webhook(body, sign(body), "evt_" + UUID.randomUUID())).isEqualTo(200);
        assertThat(orderStatus(orderId)).isEqualTo("CREATED");

        String paymentId = pay(orderId, 10_000, "captured");
        assertThat(verify(deal, orderId, paymentId).getBody().path("status").asText()).isEqualTo("FUNDED");
        assertFundedOnce(deal, 10_000);
    }

    @Test
    void webhookNeedsAValidSignatureButNoSession() {
        String body = "{\"event\":\"payment.captured\"}";
        assertThat(webhook(body, "0".repeat(64), "evt_forged")).isEqualTo(400);
        assertThat(webhook(body, null, "evt_unsigned")).isEqualTo(400);
        // Signed, but for an order this database has never seen: acknowledged, not retried
        String unknown = event("payment.captured", pay("order_elsewhere", 100, "captured"));
        assertThat(webhook(unknown, sign(unknown), "evt_" + UUID.randomUUID())).isEqualTo(200);
    }

    @Test
    void simulatedFundingAndBadOrdersAreRefused() {
        Deal deal = deal(50_000);
        ResponseEntity<JsonNode> free = post("/api/milestones/" + deal.milestoneId() + "/fund", Map.of(),
                withKey(deal.client().headers(), UUID.randomUUID().toString()));
        assertThat(free.getStatusCode().value()).isEqualTo(409);
        assertThat(free.getBody().path("code").asText()).isEqualTo("CHECKOUT_REQUIRED");

        ResponseEntity<JsonNode> asFreelancer = post("/api/payments/razorpay/order",
                Map.of("milestoneId", deal.milestoneId()),
                withKey(deal.freelancer().headers(), UUID.randomUUID().toString()));
        assertThat(asFreelancer.getStatusCode().value()).isEqualTo(403);

        Deal tiny = deal(99);
        assertThat(createOrder(tiny, UUID.randomUUID().toString()).getBody().path("code").asText())
                .isEqualTo("AMOUNT_TOO_SMALL");
        assertThat(fundCount(deal)).isZero();
    }

    @Test
    void halfSetOrUnsafeKeysStopStartup() {
        MockEnvironment dev = new MockEnvironment();
        dev.setActiveProfiles("dev");
        assertThatThrownBy(() -> new RazorpayProperties("rzp_test_x", "", "w", "u", dev))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new RazorpayProperties("rzp_live_x", "s", "w", "u", dev))
                .hasMessageContaining("dev profile");
        assertThat(new RazorpayProperties("", "", "", "u", dev).enabled()).isFalse();
        assertThat(new RazorpayProperties("rzp_test_x", "s", "w", "u", dev).mode())
                .isEqualTo(RazorpayProperties.Mode.TEST);
    }

    /* ---------------- helpers ---------------- */

    private Deal deal(long amountPaise) {
        User client = user("CLIENT");
        User freelancer = user("FREELANCER");
        long contractId = post("/api/contracts", Map.of("freelancerEmail", freelancer.email(), "title", "Pay test"),
                client.headers()).getBody().path("id").asLong();
        post("/api/contracts/" + contractId + "/accept", Map.of(), freelancer.headers());
        long milestoneId = post("/api/contracts/" + contractId + "/milestones", Map.of(
                "title", "M1", "amountPaise", amountPaise,
                "dueAt", Instant.now().plus(7, ChronoUnit.DAYS).toString()), client.headers())
                .getBody().path("id").asLong();
        return new Deal(client, freelancer, milestoneId);
    }

    private User user(String role) {
        String email = "rzp-" + UUID.randomUUID() + "@example.test";
        rest.postForEntity("/api/auth/register",
                Map.of("email", email, "password", "Secret@123", "fullName", "Pay User", "role", role), String.class);
        ResponseEntity<JsonNode> login = rest.postForEntity("/api/auth/login",
                Map.of("email", email, "password", "Secret@123"), JsonNode.class);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.add(HttpHeaders.COOKIE, login.getHeaders().getFirst(HttpHeaders.SET_COOKIE).split(";", 2)[0]);
        headers.add("X-CSRF-Token", login.getBody().path("csrfToken").asText());
        return new User(email, headers);
    }

    private static HttpHeaders withKey(HttpHeaders base, String key) {
        HttpHeaders copy = new HttpHeaders();
        copy.putAll(base);
        copy.set("Idempotency-Key", key);
        return copy;
    }

    private ResponseEntity<JsonNode> post(String path, Object body, HttpHeaders headers) {
        return rest.exchange(path, HttpMethod.POST, new HttpEntity<>(body, headers), JsonNode.class);
    }

    private ResponseEntity<JsonNode> createOrder(Deal deal, String key) {
        return post("/api/payments/razorpay/order", Map.of("milestoneId", deal.milestoneId()),
                withKey(deal.client().headers(), key));
    }

    private ResponseEntity<JsonNode> verify(Deal deal, String orderId, String paymentId) {
        String signature = RazorpaySignature.sign(
                (orderId + "|" + paymentId).getBytes(StandardCharsets.UTF_8), KEY_SECRET);
        return post("/api/payments/razorpay/verify", Map.of("razorpay_order_id", orderId,
                "razorpay_payment_id", paymentId, "razorpay_signature", signature), deal.client().headers());
    }

    private static String sign(String body) {
        return RazorpaySignature.sign(body.getBytes(StandardCharsets.UTF_8), WEBHOOK_SECRET);
    }

    private int webhook(String body, String signature, String eventId) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        if (signature != null) {
            headers.set("X-Razorpay-Signature", signature);
        }
        headers.set("x-razorpay-event-id", eventId);
        return rest.exchange("/api/webhooks/razorpay", HttpMethod.POST,
                new HttpEntity<>(body.getBytes(StandardCharsets.UTF_8), headers), String.class)
                .getStatusCode().value();
    }

    private static String event(String name, String paymentId) {
        try {
            return JSON.writeValueAsString(Map.of("event", name,
                    "payload", Map.of("payment", Map.of("entity", PAYMENTS.get(paymentId)))));
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static String pay(String orderId, long amount, String status) {
        String id = "pay_" + UUID.randomUUID().toString().replace("-", "").substring(0, 14);
        PAYMENTS.put(id, Map.of("id", id, "order_id", orderId, "amount", amount,
                "currency", "INR", "status", status));
        return id;
    }

    private int fundCount(Deal deal) {
        return jdbc.queryForObject(
                "SELECT COUNT(*) FROM ledger_transactions WHERE milestone_id = ? AND type = 'FUND'",
                Integer.class, deal.milestoneId());
    }

    private String orderStatus(String orderId) {
        return jdbc.queryForObject(
                "SELECT status FROM payment_orders WHERE razorpay_order_id = ?", String.class, orderId);
    }

    private void assertFundedOnce(Deal deal, long amountPaise) {
        assertThat(fundCount(deal)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT balance_paise FROM accounts WHERE milestone_id = ?",
                Long.class, deal.milestoneId())).isEqualTo(amountPaise);
        assertThat(jdbc.queryForObject("SELECT status FROM milestones WHERE id = ?",
                String.class, deal.milestoneId())).isEqualTo("FUNDED");
        assertThat(jdbc.queryForObject(
                "SELECT COUNT(*) FROM audit_log WHERE action = 'FUND' AND entity_id = ?",
                Integer.class, deal.milestoneId())).isEqualTo(1);
    }

    /* ---------------- Razorpay stand-in ---------------- */

    private static HttpServer startStub() {
        try {
            HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            server.createContext("/v1/orders", exchange ->
                    reply(exchange, Map.of("id", "order_stub" + System.nanoTime() + IDS.incrementAndGet())));
            server.createContext("/v1/payments/", exchange -> {
                String[] path = exchange.getRequestURI().getPath().split("/");
                String id = path[3];
                if (path.length > 4) {
                    REFUNDS.add(id);
                    reply(exchange, Map.of("id", "rfnd_" + id));
                } else {
                    reply(exchange, PAYMENTS.get(id));
                }
            });
            server.start();
            return server;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    private static void reply(HttpExchange exchange, Object body) throws IOException {
        exchange.getRequestBody().readAllBytes();
        byte[] bytes = JSON.writeValueAsBytes(body);
        exchange.getResponseHeaders().set("Content-Type", "application/json");
        exchange.sendResponseHeaders(200, bytes.length);
        exchange.getResponseBody().write(bytes);
        exchange.close();
    }
}
