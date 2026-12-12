package com.example.escrow;

import com.example.escrow.web.AuthController;
import com.example.escrow.web.ErrorResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class AuthIntegrationTest {

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID() + "@example.test";
    }

    @Test
    void jspHealthUiRendersWithJstl() {
        ResponseEntity<String> res = restTemplate.getForEntity("/health-ui", String.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(res.getBody()).contains("Milestone Escrow JSP + JSTL OK");
    }

    @Test
    void registerCreatesUserAndWalletAccount() {
        String email = uniqueEmail("client");
        Map<String, Object> body = Map.of(
                "email", email,
                "password", "Secret@123",
                "fullName", "Alice Client",
                "role", "CLIENT"
        );

        ResponseEntity<AuthController.UserSummary> res = restTemplate.postForEntity(
                "/api/auth/register", body, AuthController.UserSummary.class);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(res.getBody()).isNotNull();
        Long userId = res.getBody().id();
        assertThat(userId).isNotNull();
        assertThat(res.getBody().email()).isEqualTo(email);

        Integer walletCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM accounts WHERE type = 'WALLET' AND user_id = ? AND balance_paise = 0",
                Integer.class, userId);
        assertThat(walletCount).isEqualTo(1);
    }

    @Test
    void registerRejectsAdminOrArbitratorRole() {
        Map<String, Object> body = Map.of(
                "email", uniqueEmail("admin"),
                "password", "Secret@123",
                "fullName", "Sneaky Admin",
                "role", "ADMIN"
        );

        ResponseEntity<ErrorResponse> res = restTemplate.postForEntity(
                "/api/auth/register", body, ErrorResponse.class);

        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().code()).isEqualTo("INVALID_ROLE");
    }

    @Test
    void loginRotatesSessionSetsHttpOnlyCookieAndEnforcesCsrfOnLogout() {
        String email = uniqueEmail("freelancer");
        restTemplate.postForEntity("/api/auth/register", Map.of(
                "email", email,
                "password", "Secret@123",
                "fullName", "Bob Freelancer",
                "role", "FREELANCER"
        ), AuthController.UserSummary.class);

        // 1. Login
        ResponseEntity<AuthController.LoginResponse> loginRes = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", email, "password", "Secret@123"),
                AuthController.LoginResponse.class);

        assertThat(loginRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(loginRes.getBody()).isNotNull();
        String csrf1 = loginRes.getBody().csrfToken();
        assertThat(csrf1).isNotBlank();

        List<String> setCookies = loginRes.getHeaders().get(HttpHeaders.SET_COOKIE);
        assertThat(setCookies).isNotNull().isNotEmpty();
        String sessionCookie1 = setCookies.get(0);
        assertThat(sessionCookie1).contains("ESCROW_SESSION=").contains("HttpOnly");
        String cookieHeader1 = sessionCookie1.split(";", 2)[0];

        // 2. Re-login with existing cookie -> must rotate session ID
        HttpHeaders reloginHeaders = new HttpHeaders();
        reloginHeaders.setContentType(MediaType.APPLICATION_JSON);
        reloginHeaders.add(HttpHeaders.COOKIE, cookieHeader1);
        ResponseEntity<AuthController.LoginResponse> loginRes2 = restTemplate.postForEntity(
                "/api/auth/login",
                new HttpEntity<>(Map.of("email", email, "password", "Secret@123"), reloginHeaders),
                AuthController.LoginResponse.class);

        assertThat(loginRes2.getStatusCode()).isEqualTo(HttpStatus.OK);
        String csrf2 = loginRes2.getBody().csrfToken();
        String cookieHeader2 = loginRes2.getHeaders().getFirst(HttpHeaders.SET_COOKIE).split(";", 2)[0];
        assertThat(cookieHeader2).isNotEqualTo(cookieHeader1);

        // 3. Logout without CSRF token -> 403 CSRF_INVALID
        HttpHeaders noCsrfHeaders = new HttpHeaders();
        noCsrfHeaders.add(HttpHeaders.COOKIE, cookieHeader2);
        ResponseEntity<ErrorResponse> noCsrfLogout = restTemplate.postForEntity(
                "/api/auth/logout",
                new HttpEntity<>(null, noCsrfHeaders),
                ErrorResponse.class);
        assertThat(noCsrfLogout.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(noCsrfLogout.getBody()).isNotNull();
        assertThat(noCsrfLogout.getBody().code()).isEqualTo("CSRF_INVALID");

        // 4. Logout with valid CSRF token -> 200 OK
        HttpHeaders validHeaders = new HttpHeaders();
        validHeaders.add(HttpHeaders.COOKIE, cookieHeader2);
        validHeaders.add("X-CSRF-Token", csrf2);
        ResponseEntity<Map> logoutRes = restTemplate.postForEntity(
                "/api/auth/logout",
                new HttpEntity<>(null, validHeaders),
                Map.class);
        assertThat(logoutRes.getStatusCode()).isEqualTo(HttpStatus.OK);

        // 5. Subsequent /api/auth/me with invalidated cookie -> 401 UNAUTHORIZED
        ResponseEntity<ErrorResponse> afterLogout = restTemplate.exchange(
                "/api/auth/me",
                HttpMethod.GET,
                new HttpEntity<>(noCsrfHeaders),
                ErrorResponse.class);
        assertThat(afterLogout.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(afterLogout.getBody()).isNotNull();
        assertThat(afterLogout.getBody().code()).isEqualTo("UNAUTHORIZED");
    }

    @Test
    void unauthenticatedApiRequestReturns401Json() {
        ResponseEntity<ErrorResponse> res = restTemplate.getForEntity("/api/auth/me", ErrorResponse.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(res.getBody()).isNotNull();
        assertThat(res.getBody().code()).isEqualTo("UNAUTHORIZED");
    }
}
