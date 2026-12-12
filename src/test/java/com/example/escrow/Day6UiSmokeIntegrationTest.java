package com.example.escrow;

import com.example.escrow.web.AuthController;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class Day6UiSmokeIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    private String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID() + "@example.test";
    }

    private String registerAndLoginCookie(String email, String fullName, String role) {
        restTemplate.postForEntity("/api/auth/register", Map.of(
                "email", email,
                "password", "Secret@123",
                "fullName", fullName,
                "role", role
        ), AuthController.UserSummary.class);

        ResponseEntity<AuthController.LoginResponse> loginRes = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", email, "password", "Secret@123"),
                AuthController.LoginResponse.class);
        assertThat(loginRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        List<String> cookies = loginRes.getHeaders().get(HttpHeaders.SET_COOKIE);
        assertThat(cookies).isNotNull().isNotEmpty();
        return cookies.get(0).split(";", 2)[0];
    }

    @Test
    void loginPageAndStaticAssetsRenderWithoutErrors() {
        ResponseEntity<String> loginPage = restTemplate.getForEntity("/login", String.class);
        assertThat(loginPage.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(loginPage.getBody())
                .contains("Milestone Escrow")
                .contains("id=\"login-form\"")
                .contains("id=\"register-form\"")
                .contains("/js/tailwind-fallback.js")
                .contains("/js/api.js")
                .contains("/js/auth.js");

        ResponseEntity<String> apiJs = restTemplate.getForEntity("/js/api.js", String.class);
        assertThat(apiJs.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(apiJs.getBody()).contains("Idempotency-Key").contains("X-CSRF-Token");

        ResponseEntity<String> fallbackJs = restTemplate.getForEntity("/js/tailwind-fallback.js", String.class);
        assertThat(fallbackJs.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(fallbackJs.getBody()).isNotBlank();
    }

    @Test
    void authenticatedDashboardAndInspectorRenderWithExpectedJstlMarkers() {
        String email = uniqueEmail("client-ui");
        String cookie = registerAndLoginCookie(email, "UI Client", "CLIENT");

        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.COOKIE, cookie);
        HttpEntity<Void> entity = new HttpEntity<>(headers);

        ResponseEntity<String> dashboard = restTemplate.exchange(
                "/dashboard", HttpMethod.GET, entity, String.class);
        assertThat(dashboard.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(dashboard.getBody())
                .contains("CLIENT Workspace")
                .contains("UI Client")
                .contains("id=\"create-contract-form\"")
                .contains("id=\"contracts-container\"")
                .contains("id=\"nav-logout-btn\"")
                .contains("/js/dashboard.js");

        ResponseEntity<String> inspector = restTemplate.exchange(
                "/inspector", HttpMethod.GET, entity, String.class);
        assertThat(inspector.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(inspector.getBody())
                .contains("Live Ledger &amp; Audit Inspector")
                .contains("id=\"inspector-accounts-container\"")
                .contains("id=\"inspector-ledger-container\"")
                .contains("id=\"inspector-audit-container\"")
                .contains("/js/inspector.js");

        // CLIENT cannot query arbitrator dispute queue
        ResponseEntity<String> disputesForbidden = restTemplate.exchange(
                "/api/disputes", HttpMethod.GET, entity, String.class);
        assertThat(disputesForbidden.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }
}
