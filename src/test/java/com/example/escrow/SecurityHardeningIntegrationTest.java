package com.example.escrow;

import com.example.escrow.payment.RazorpayProperties;
import com.example.escrow.security.RateLimitFilter;
import com.example.escrow.service.DeliverableService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.ActiveProfiles;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** One test per finding of the security audit. The prod-only ones are in ProdHardeningIntegrationTest. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class SecurityHardeningIntegrationTest {

    @Autowired
    private TestRestTemplate rest;

    @LocalServerPort
    private int port;

    private record User(String email, HttpHeaders headers) {
    }

    private User signUp(String role) {
        String email = role.toLowerCase() + "-" + UUID.randomUUID() + "@example.test";
        rest.postForEntity("/api/auth/register",
                Map.of("email", email, "password", "Secret@123", "fullName", role, "role", role), String.class);
        ResponseEntity<JsonNode> login = rest.postForEntity("/api/auth/login",
                Map.of("email", email, "password", "Secret@123"), JsonNode.class);
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.add(HttpHeaders.COOKIE, login.getHeaders().getFirst(HttpHeaders.SET_COOKIE).split(";", 2)[0]);
        headers.add("X-CSRF-Token", login.getBody().get("csrfToken").asText());
        return new User(email, headers);
    }

    private ResponseEntity<JsonNode> post(String path, Object body, User user) {
        HttpHeaders headers = new HttpHeaders();
        headers.putAll(user.headers());
        headers.set("Idempotency-Key", UUID.randomUUID().toString());
        return rest.exchange(path, HttpMethod.POST, new HttpEntity<>(body, headers), JsonNode.class);
    }

    private long activeContract(User client, User freelancer) {
        long id = post("/api/contracts", Map.of("freelancerEmail", freelancer.email(), "title", "Audit"), client)
                .getBody().get("id").asLong();
        post("/api/contracts/" + id + "/accept", null, freelancer);
        return id;
    }

    private ResponseEntity<JsonNode> addMilestone(long contractId, long amountPaise, User client) {
        return post("/api/contracts/" + contractId + "/milestones", Map.of(
                "title", "M", "amountPaise", amountPaise,
                "dueAt", Instant.now().plus(7, ChronoUnit.DAYS).toString()), client);
    }

    @Test
    void encodedPathCannotSkipTheSessionOrCsrfChecks() {
        User client = signUp("CLIENT");
        URI encoded = URI.create("http://localhost:" + port + "/%61pi/contracts");

        assertThat(rest.getForEntity(encoded, String.class).getStatusCode().value()).isEqualTo(401);

        HttpHeaders noCsrf = new HttpHeaders();
        noCsrf.setContentType(MediaType.APPLICATION_JSON);
        noCsrf.add(HttpHeaders.COOKIE, client.headers().getFirst(HttpHeaders.COOKIE));
        ResponseEntity<String> forged = rest.exchange(encoded, HttpMethod.POST,
                new HttpEntity<>(Map.of("freelancerEmail", "x@example.test", "title", "t"), noCsrf), String.class);
        assertThat(forged.getStatusCode().value()).isEqualTo(403);
        assertThat(forged.getBody()).contains("CSRF_INVALID");
    }

    @Test
    void responsesCarrySecurityHeaders() {
        HttpHeaders headers = rest.getForEntity("/api/payments/razorpay/config", String.class).getHeaders();
        assertThat(headers.get("X-Content-Type-Options")).containsExactly("nosniff");
        assertThat(headers.get("X-Frame-Options")).containsExactly("DENY");
        assertThat(headers.getFirst("Referrer-Policy")).isEqualTo("strict-origin-when-cross-origin");
        // Plain HTTP: no HSTS
        assertThat(headers.getFirst("Strict-Transport-Security")).isNull();
    }

    @Test
    void milestoneAmountHasAnUpperBound() {
        User client = signUp("CLIENT");
        User freelancer = signUp("FREELANCER");
        long contract = activeContract(client, freelancer);

        assertThat(addMilestone(contract, 1_000_000_000L, client).getStatusCode().value()).isEqualTo(201);
        for (long tooLarge : new long[]{1_000_000_001L, Long.MAX_VALUE}) {
            assertThat(addMilestone(contract, tooLarge, client).getStatusCode().value()).isEqualTo(422);
        }
    }

    @Test
    void demoLoginIsOffUnlessSwitchedOn() {
        ResponseEntity<JsonNode> status = rest.getForEntity("/api/auth/demo", JsonNode.class);
        assertThat(status.getBody().get("login").asBoolean()).isFalse();
        assertThat(rest.postForEntity("/api/auth/demo", Map.of("role", "CLIENT"), String.class)
                .getStatusCode().value()).isEqualTo(404);
    }

    @Test
    void deliverableWithAnUnservableContentTypeStaysDownloadable() throws Exception {
        User client = signUp("CLIENT");
        User freelancer = signUp("FREELANCER");
        long contract = activeContract(client, freelancer);

        for (String type : new String[]{"*/*", "text/*", "not a type"}) {
            long milestone = addMilestone(contract, 10_000, client).getBody().get("id").asLong();
            post("/api/milestones/" + milestone + "/fund", null, client);

            String boundary = "x" + UUID.randomUUID();
            byte[] body = ("--" + boundary + "\r\n"
                    + "Content-Disposition: form-data; name=\"file\"; filename=\"work.txt\"\r\n"
                    + "Content-Type: " + type + "\r\n\r\n"
                    + "the work\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8);
            HttpHeaders headers = new HttpHeaders();
            headers.putAll(freelancer.headers());
            headers.set(HttpHeaders.CONTENT_TYPE, "multipart/form-data; boundary=" + boundary);
            headers.set("Idempotency-Key", UUID.randomUUID().toString());
            ResponseEntity<String> uploaded = rest.exchange("/api/milestones/" + milestone + "/deliverables",
                    HttpMethod.POST, new HttpEntity<>(body, headers), String.class);
            assertThat(uploaded.getStatusCode().value()).isEqualTo(201);
            long id = new ObjectMapper().readTree(uploaded.getBody()).get("id").asLong();

            ResponseEntity<byte[]> download = rest.exchange("/api/deliverables/" + id + "/download",
                    HttpMethod.GET, new HttpEntity<>(client.headers()), byte[].class);
            assertThat(download.getStatusCode().value()).as(type).isEqualTo(200);
            assertThat(new String(download.getBody(), StandardCharsets.UTF_8)).isEqualTo("the work");
        }
    }

    @Test
    void storedContentTypesAreAlwaysServable() {
        assertThat(DeliverableService.normalizeContentType("application/pdf")).isEqualTo("application/pdf");
        for (String bad : new String[]{null, "", "*/*", "image/*", "text/plain; a=\"é\"", "a/b\r\nX: y"}) {
            assertThat(DeliverableService.normalizeContentType(bad)).isEqualTo("application/octet-stream");
        }
    }

    @Test
    void prodRefusesToStartWithoutRazorpayKeys() {
        MockEnvironment prod = new MockEnvironment();
        prod.setActiveProfiles("prod");
        assertThatThrownBy(() -> new RazorpayProperties("", "", "", "http://unused", prod))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void rateLimitRefusesThenRecoversAfterAMinute() throws Exception {
        AtomicLong now = new AtomicLong(1_000);
        Clock clock = new Clock() {
            public ZoneOffset getZone() {
                return ZoneOffset.UTC;
            }

            public Clock withZone(java.time.ZoneId zone) {
                return this;
            }

            public Instant instant() {
                return Instant.ofEpochMilli(now.get());
            }
        };
        RateLimitFilter filter = new RateLimitFilter(
                new RateLimitFilter.Limits(2, 2, 2, 2, 2, 2, 2, 100), new ObjectMapper(), clock);

        for (String path : new String[]{"/api/auth/login", "/api/auth/register",
                "/api/auth/otp/request", "/api/auth/password/change",
                "/api/payments/razorpay/order", "/api/milestones/7/deliverables"}) {
            assertThat(call(filter, path)).isEqualTo(200);
            assertThat(call(filter, path)).isEqualTo(200);
            assertThat(call(filter, path)).as(path).isEqualTo(429);
        }
        now.addAndGet(60_000);
        assertThat(call(filter, "/api/auth/login")).isEqualTo(200);
    }

    private static int call(RateLimitFilter filter, String path) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", path);
        request.setServletPath(path);
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter.doFilter(request, response, new MockFilterChain());
        return response.getStatus();
    }
}
