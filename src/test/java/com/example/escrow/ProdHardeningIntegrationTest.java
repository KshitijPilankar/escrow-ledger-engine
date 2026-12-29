package com.example.escrow;

import com.example.escrow.config.ProdAccountGuard;
import com.example.escrow.domain.UserRole;
import com.example.escrow.service.AuthService;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** The prod profile with the portfolio demo switched on. "test" comes last so its database wins. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "escrow.razorpay.key-id=rzp_test_stub",
        "escrow.razorpay.key-secret=stub-key-secret",
        "escrow.razorpay.webhook-secret=stub-webhook-secret",
        "escrow.demo.login=true",
        "escrow.rate-limit.enabled=true",
        "escrow.rate-limit.login=6"
})
@ActiveProfiles({"prod", "test"})
class ProdHardeningIntegrationTest {

    @Autowired
    private TestRestTemplate rest;

    @Autowired
    private AuthService authService;

    @Autowired
    private ProdAccountGuard guard;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void demoLoginLeftoverAccountsSecureCookieAndRateLimit() {
        HttpHeaders https = new HttpHeaders();
        https.set("X-Forwarded-Proto", "https");
        https.set("Content-Type", "application/json");

        // 1. Client signs in without a password; the cookie is Secure and HSTS is sent
        ResponseEntity<JsonNode> client = demo("CLIENT", https);
        assertThat(client.getStatusCode().value()).isEqualTo(200);
        assertThat(client.getBody().get("email").asText()).isEqualTo("client@escrow.test");
        assertThat(client.getHeaders().getFirst(HttpHeaders.SET_COOKIE))
                .contains("Secure").contains("HttpOnly").contains("SameSite=Lax");
        assertThat(client.getHeaders().getFirst("Strict-Transport-Security")).isNotNull();

        // 2. The demo never opens a privileged account
        assertThat(demo("ADMIN", https).getStatusCode().value()).isEqualTo(403);
        assertThat(demo("ARBITRATOR", https).getStatusCode().value()).isEqualTo(403);

        // 3. An admin left over from a dev database is switched off at start
        authService.seedUserIfMissing("admin@escrow.test", "Admin@1234", "Platform Admin", UserRole.ADMIN);
        guard.run(new DefaultApplicationArguments());
        assertThat(jdbc.queryForObject(
                "SELECT active FROM users WHERE email = 'admin@escrow.test'", Boolean.class)).isFalse();
        assertThat(rest.postForEntity("/api/auth/login",
                Map.of("email", "admin@escrow.test", "password", "Admin@1234"), String.class)
                .getStatusCode().value()).isEqualTo(401);

        // 4. Sign-ins are limited per address (4 used above, the limit here is 6)
        demo("FREELANCER", https);
        demo("FREELANCER", https);
        ResponseEntity<JsonNode> limited = demo("FREELANCER", https);
        assertThat(limited.getStatusCode().value()).isEqualTo(429);
        assertThat(limited.getHeaders().getFirst(HttpHeaders.RETRY_AFTER)).isNotBlank();
    }

    private ResponseEntity<JsonNode> demo(String role, HttpHeaders headers) {
        return rest.postForEntity("/api/auth/demo", new HttpEntity<>(Map.of("role", role), headers), JsonNode.class);
    }
}
