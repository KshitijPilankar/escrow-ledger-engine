package com.example.escrow;

import com.example.escrow.ledger.InspectorDao;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.util.LinkedMultiValueMap;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class SettingsAndPayoutIntegrationTest {

    private static final String ACCOUNT = "50100012345678";

    @Autowired
    private TestRestTemplate rest;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private InspectorDao inspectorDao;

    private record User(long id, String email, HttpHeaders headers) {
    }

    @Test
    void settingsAreSavedPerUserAndTheAccountNumberIsNeverReturned() {
        User user = user("FREELANCER");
        assertThat(get("/api/settings", user).path("updatedAt").isNull()).isTrue();
        assertThat(get("/api/settings", user).path("payoutThresholdPaise").asLong()).isEqualTo(50_000);

        Map<String, Object> body = new HashMap<>(Map.of(
                "billingName", "Priya Sharma", "pan", "abcde1234f", "gstin", "27ABCDE1234F1Z5",
                "payoutMethod", "BANK", "bankAccountHolder", "Priya Sharma",
                "bankAccountNumber", ACCOUNT, "bankIfsc", "HDFC0001234"));
        ResponseEntity<JsonNode> saved = put(body, user);

        assertThat(saved.getStatusCode().value()).isEqualTo(200);
        assertThat(saved.getBody().path("pan").asText()).isEqualTo("ABCDE1234F");
        assertThat(saved.getBody().path("bankAccountLast4").asText()).isEqualTo("5678");
        assertThat(saved.getBody().path("hasBankAccount").asBoolean()).isTrue();
        assertThat(saved.getBody().toString()).doesNotContain(ACCOUNT);
        assertThat(get("/api/settings", user).toString()).doesNotContain(ACCOUNT);
        byte[] stored = encryptedAccount(user);
        assertThat(new String(stored, StandardCharsets.ISO_8859_1)).doesNotContain(ACCOUNT);

        // Saving again without the number keeps the stored one
        body.remove("bankAccountNumber");
        body.put("city", "Mumbai");
        assertThat(put(body, user).getBody().path("bankAccountLast4").asText()).isEqualTo("5678");
        assertThat(encryptedAccount(user)).isEqualTo(stored);

        assertThat(get("/api/settings", user("FREELANCER")).path("hasBankAccount").asBoolean()).isFalse();
    }

    @Test
    void malformedTaxAndBankDetailsAreRejected() {
        User user = user("CLIENT");
        List<Map<String, Object>> bad = List.of(
                Map.of("pan", "ABC123"),
                Map.of("gstin", "27ABCDE1234F1X5"),
                Map.of("pan", "ZZZZZ9999Z", "gstin", "27ABCDE1234F1Z5"),
                Map.of("bankIfsc", "HDFC1001234"),
                Map.of("upiId", "not-a-upi"),
                Map.of("bankAccountNumber", "12ab"));
        for (Map<String, Object> body : bad) {
            ResponseEntity<JsonNode> response = put(body, user);
            assertThat(response.getStatusCode().value()).as(body.toString()).isEqualTo(422);
            assertThat(response.getBody().path("code").asText()).isEqualTo("VALIDATION_ERROR");
        }
        assertThat(get("/api/settings", user).path("updatedAt").isNull()).isTrue();
    }

    @Test
    void withdrawalNeedsADestinationTheThresholdAndTheBalance() {
        User freelancer = freelancerWith(100_000);
        assertCode(withdraw(freelancer, 60_000, key()), 409, "PAYOUT_METHOD_MISSING");

        put(Map.of("payoutMethod", "UPI", "upiId", "priya@okhdfcbank"), freelancer);
        assertCode(withdraw(freelancer, 49_900, key()), 422, "BELOW_THRESHOLD");
        assertCode(withdraw(freelancer, 100_100, key()), 409, "INSUFFICIENT_BALANCE");

        assertThat(balance(freelancer)).isEqualTo(100_000);
        assertThat(payoutCount(freelancer)).isZero();
    }

    @Test
    void retryingAWithdrawalPaysOnceAndTheLedgerStaysBalanced() {
        User freelancer = freelancerWith(200_000);
        put(Map.of("payoutMethod", "UPI", "upiId", "priya@okhdfcbank"), freelancer);
        String key = key();

        ResponseEntity<JsonNode> first = withdraw(freelancer, 75_000, key);
        ResponseEntity<JsonNode> again = withdraw(freelancer, 75_000, key);

        assertThat(first.getStatusCode().value()).isEqualTo(200);
        assertThat(first.getBody().path("status").asText()).isEqualTo("COMPLETED");
        assertThat(first.getBody().path("referenceCode").asText()).startsWith("PAY-");
        assertThat(again.getBody()).isEqualTo(first.getBody());
        assertCode(withdraw(freelancer, 80_000, key), 422, "IDEMPOTENCY_CONFLICT");
        assertThat(payoutCount(freelancer)).isEqualTo(1);
        assertThat(balance(freelancer)).isEqualTo(125_000);

        JsonNode wallet = get("/api/payouts", freelancer);
        assertThat(wallet.path("balancePaise").asLong()).isEqualTo(125_000);
        assertThat(wallet.path("payouts")).hasSize(1);
        assertThat(wallet.path("destination").path("summary").asText()).isEqualTo("priya@okhdfcbank");

        JsonNode row = get("/api/inspector/ledger", freelancer).get(0);
        assertThat(row.path("type").asText()).isEqualTo("PAYOUT");
        assertThat(row.path("debitAccountType").asText()).isEqualTo("WALLET");
        assertThat(row.path("creditAccountType").asText()).isEqualTo("SETTLEMENT");
        assertThat(row.path("payoutReference").asText()).isEqualTo(first.getBody().path("referenceCode").asText());
        assertThat(get("/api/wallet/entries", freelancer).get(0).path("amountPaise").asLong()).isEqualTo(-75_000);
        assertThat(get("/api/inspector/ledger", user("FREELANCER"))).isEmpty();
        assertThat(get("/api/inspector/audit", freelancer).get(0).path("action").asText()).isEqualTo("WITHDRAW");

        assertNoDrift();
    }

    @Test
    void twoWithdrawalsOfTheSameBalanceCannotBothSucceed() throws Exception {
        User freelancer = freelancerWith(100_000);
        put(Map.of("payoutMethod", "UPI", "upiId", "priya@okhdfcbank"), freelancer);

        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            var a = pool.submit(() -> withdraw(freelancer, 100_000, key()).getStatusCode().value());
            var b = pool.submit(() -> withdraw(freelancer, 100_000, key()).getStatusCode().value());
            assertThat(List.of(a.get(), b.get())).containsExactlyInAnyOrder(200, 409);
        } finally {
            pool.shutdown();
        }
        assertThat(balance(freelancer)).isZero();
        assertThat(payoutCount(freelancer)).isEqualTo(1);
        assertNoDrift();
    }

    /* ---------------------------------------------------------------- helpers */

    /** A freelancer paid through the real flow: fund, deliver, approve. */
    private User freelancerWith(long paise) {
        User client = user("CLIENT");
        User freelancer = user("FREELANCER");
        long contractId = post("/api/contracts", Map.of("freelancerEmail", freelancer.email(), "title", "Payout"),
                client.headers()).getBody().path("id").asLong();
        post("/api/contracts/" + contractId + "/accept", Map.of(), freelancer.headers());
        long milestoneId = post("/api/contracts/" + contractId + "/milestones", Map.of(
                "title", "M1", "amountPaise", paise,
                "dueAt", Instant.now().plus(7, ChronoUnit.DAYS).toString()), client.headers())
                .getBody().path("id").asLong();
        post("/api/milestones/" + milestoneId + "/fund", Map.of(), withKey(client.headers(), key()));

        HttpHeaders upload = withKey(freelancer.headers(), key());
        upload.setContentType(MediaType.MULTIPART_FORM_DATA);
        LinkedMultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("file", new ByteArrayResource("done".getBytes(StandardCharsets.UTF_8)) {
            @Override
            public String getFilename() {
                return "work.txt";
            }
        });
        post("/api/milestones/" + milestoneId + "/deliverables", form, upload);
        ResponseEntity<JsonNode> approved =
                post("/api/milestones/" + milestoneId + "/approve", Map.of(), withKey(client.headers(), key()));
        assertThat(approved.getStatusCode().value()).isEqualTo(200);
        return freelancer;
    }

    private User user(String role) {
        String email = "pay-" + UUID.randomUUID() + "@example.test";
        rest.postForEntity("/api/auth/register",
                Map.of("email", email, "password", "Secret@123", "fullName", "Pay User", "role", role), String.class);
        ResponseEntity<JsonNode> login = rest.postForEntity("/api/auth/login",
                Map.of("email", email, "password", "Secret@123"), JsonNode.class);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.add(HttpHeaders.COOKIE, login.getHeaders().getFirst(HttpHeaders.SET_COOKIE).split(";", 2)[0]);
        headers.add("X-CSRF-Token", login.getBody().path("csrfToken").asText());
        return new User(login.getBody().path("id").asLong(), email, headers);
    }

    private static String key() {
        return UUID.randomUUID().toString();
    }

    private static HttpHeaders withKey(HttpHeaders base, String key) {
        HttpHeaders copy = new HttpHeaders();
        copy.putAll(base);
        copy.set("Idempotency-Key", key);
        return copy;
    }

    private JsonNode get(String path, User user) {
        return rest.exchange(path, HttpMethod.GET, new HttpEntity<>(user.headers()), JsonNode.class).getBody();
    }

    private ResponseEntity<JsonNode> post(String path, Object body, HttpHeaders headers) {
        return rest.exchange(path, HttpMethod.POST, new HttpEntity<>(body, headers), JsonNode.class);
    }

    private ResponseEntity<JsonNode> put(Map<String, Object> body, User user) {
        return rest.exchange("/api/settings", HttpMethod.PUT, new HttpEntity<>(body, user.headers()), JsonNode.class);
    }

    private ResponseEntity<JsonNode> withdraw(User user, long paise, String key) {
        return post("/api/payouts/withdraw", Map.of("amountPaise", paise), withKey(user.headers(), key));
    }

    private static void assertCode(ResponseEntity<JsonNode> response, int status, String code) {
        assertThat(response.getStatusCode().value()).isEqualTo(status);
        assertThat(response.getBody().path("code").asText()).isEqualTo(code);
    }

    private byte[] encryptedAccount(User user) {
        return jdbc.queryForObject("SELECT bank_account_encrypted FROM user_settings WHERE user_id = ?",
                byte[].class, user.id());
    }

    private long balance(User user) {
        return jdbc.queryForObject("SELECT balance_paise FROM accounts WHERE user_id = ?", Long.class, user.id());
    }

    private int payoutCount(User user) {
        return jdbc.queryForObject("SELECT COUNT(*) FROM payout_requests WHERE user_id = ?", Integer.class, user.id());
    }

    private void assertNoDrift() {
        assertThat(inspectorDao.checkHealth().healthy()).isTrue();
        assertThat(jdbc.queryForObject("SELECT SUM(balance_paise) FROM accounts", Long.class)).isZero();
    }
}
