package com.example.escrow;

import com.example.escrow.service.AuthService;
import com.example.escrow.web.AuthController.LoginResponse;
import com.example.escrow.web.ErrorResponse;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;

import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class RoleOnboardingIntegrationTest {

    private static final String PASSWORD = "Secret@123";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private AuthService authService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    private record Device(String cookie, LoginResponse user) {
    }

    /** A new Google account. The test gives it a known password so it can open real HTTP sessions. */
    private String newGoogleUser() {
        String email = "google-" + UUID.randomUUID() + "@example.test";
        authService.signInWithGoogle(email, "New Googler");
        jdbcTemplate.update("UPDATE users SET password_hash = ? WHERE email = ?", passwordEncoder.encode(PASSWORD), email);
        return email;
    }

    private Device signIn(String email) {
        ResponseEntity<LoginResponse> res = restTemplate.postForEntity(
                "/api/auth/login", Map.of("email", email, "password", PASSWORD), LoginResponse.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
        return new Device(res.getHeaders().getFirst(HttpHeaders.SET_COOKIE).split(";", 2)[0], res.getBody());
    }

    private <T> ResponseEntity<T> call(Device device, HttpMethod method, String path, Object body, Class<T> type) {
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.COOKIE, device.cookie());
        headers.add("X-CSRF-Token", device.user().csrfToken());
        return restTemplate.exchange(path, method, new HttpEntity<>(body, headers), type);
    }

    private <T> ResponseEntity<T> choose(Device device, String role, Class<T> type) {
        return call(device, HttpMethod.POST, "/api/auth/onboarding/role", Map.of("role", role), type);
    }

    private LoginResponse me(Device device) {
        return call(device, HttpMethod.GET, "/api/auth/me", null, LoginResponse.class).getBody();
    }

    private void assertStored(String email, String role, boolean needsSelection) {
        Map<String, Object> row = jdbcTemplate.queryForMap(
                "SELECT role, needs_role_selection AS pending FROM users WHERE email = ?", email);
        assertThat(row).containsEntry("role", role).containsEntry("pending", needsSelection);
    }

    @ParameterizedTest
    @ValueSource(strings = {"CLIENT", "FREELANCER"})
    void newGoogleUserChoosesRoleOnceForEveryDevice(String role) {
        String email = newGoogleUser();
        assertStored(email, "CLIENT", true);
        Device laptop = signIn(email);
        Device phone = signIn(email);
        assertThat(laptop.user().needsRoleSelection()).isTrue();
        assertThat(me(laptop).needsRoleSelection()).isTrue();

        // The workspace stays shut until the choice is made
        ResponseEntity<ErrorResponse> early = call(laptop, HttpMethod.GET, "/api/contracts", null, ErrorResponse.class);
        assertThat(early.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(early.getBody().code()).isEqualTo("ROLE_SELECTION_REQUIRED");

        ResponseEntity<LoginResponse> chosen = choose(laptop, role, LoginResponse.class);
        assertThat(chosen.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(chosen.getBody()).isEqualTo(me(laptop));
        for (Device device : new Device[]{laptop, phone}) {
            assertThat(me(device).role().name()).isEqualTo(role);
            assertThat(me(device).needsRoleSelection()).isFalse();
            assertThat(call(device, HttpMethod.GET, "/api/contracts", null, String.class).getStatusCode())
                    .isEqualTo(HttpStatus.OK);
        }
        assertStored(email, role, false);

        ResponseEntity<ErrorResponse> again = choose(phone, "CLIENT", ErrorResponse.class);
        assertThat(again.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(again.getBody().code()).isEqualTo("ROLE_ALREADY_SELECTED");
        assertStored(email, role, false);

        // Signing in with Google later does not ask again
        assertThat(authService.signInWithGoogle(email, "New Googler").user().isNeedsRoleSelection()).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"ADMIN", "ARBITRATOR", "client", "OWNER", ""})
    void otherRolesAreRejectedAndChangeNothing(String role) {
        String email = newGoogleUser();
        Device device = signIn(email);

        assertThat(choose(device, role, ErrorResponse.class).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);

        assertStored(email, "CLIENT", true);
        assertThat(me(device).needsRoleSelection()).isTrue();
    }

    @Test
    void passwordAccountsNeverNeedToChoose() {
        String email = "plain-" + UUID.randomUUID() + "@example.test";
        restTemplate.postForEntity("/api/auth/register", Map.of(
                "email", email, "password", PASSWORD, "fullName", "Plain User", "role", "FREELANCER"), String.class);
        assertThat(authService.signInWithGoogle(email, "Plain User").user().isNeedsRoleSelection()).isFalse();
        jdbcTemplate.update("UPDATE users SET password_hash = ? WHERE email = ?", passwordEncoder.encode(PASSWORD), email);

        Device device = signIn(email);
        assertThat(device.user().needsRoleSelection()).isFalse();
        assertThat(choose(device, "CLIENT", ErrorResponse.class).getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertStored(email, "FREELANCER", false);
    }

    @Test
    void choosingNeedsASessionAndCsrfToken() {
        assertThat(restTemplate.postForEntity(
                "/api/auth/onboarding/role", Map.of("role", "CLIENT"), ErrorResponse.class).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);

        String email = newGoogleUser();
        HttpHeaders cookieOnly = new HttpHeaders();
        cookieOnly.add(HttpHeaders.COOKIE, signIn(email).cookie());
        assertThat(restTemplate.postForEntity("/api/auth/onboarding/role",
                new HttpEntity<>(Map.of("role", "CLIENT"), cookieOnly), ErrorResponse.class).getStatusCode())
                .isEqualTo(HttpStatus.FORBIDDEN);
        assertStored(email, "CLIENT", true);
    }
}
