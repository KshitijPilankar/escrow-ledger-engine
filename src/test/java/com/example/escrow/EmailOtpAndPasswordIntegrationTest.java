package com.example.escrow;

import com.example.escrow.mail.EmailMessage;
import com.example.escrow.mail.EmailSender;
import com.fasterxml.jackson.databind.JsonNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@TestPropertySource(properties = "escrow.signup.verify-email=true")
@Import(EmailOtpAndPasswordIntegrationTest.Outbox.class)
class EmailOtpAndPasswordIntegrationTest {

    private static final String PASSWORD = "Secret@123";
    private static final String NEW_PASSWORD = "Another@456";
    private static final Pattern CODE = Pattern.compile("(?m)^(\\d{6})$");
    private static final List<EmailMessage> SENT = new CopyOnWriteArrayList<>();

    @TestConfiguration
    static class Outbox {
        @Bean
        @Primary
        EmailSender recordingEmailSender() {
            return SENT::add;
        }
    }

    @Autowired
    private TestRestTemplate rest;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void emptyOutbox() {
        SENT.clear();
    }

    private String signUp() {
        String email = newEmail();
        requestCode(email, "REGISTER");
        assertThat(register(email, lastCode()).getStatusCode().value()).isEqualTo(201);
        SENT.clear();
        return email;
    }

    private static String newEmail() {
        return "otp-" + UUID.randomUUID() + "@example.test";
    }

    private ResponseEntity<JsonNode> register(String email, String code) {
        Map<String, Object> body = new HashMap<>(Map.of(
                "email", email, "password", PASSWORD, "fullName", "Otp User", "role", "CLIENT"));
        if (code != null) {
            body.put("otp", code);
        }
        return post("/api/auth/register", body);
    }

    @Test
    void signUpNeedsTheCodeSentToThatAddress() {
        String email = newEmail();
        assertThat(register(email, null).getStatusCode().value()).isEqualTo(422);
        assertThat(register(email, "123456").getStatusCode().value()).isEqualTo(401);

        requestCode(email, "REGISTER");
        String code = lastCode();
        assertThat(register(email, wrong(code)).getStatusCode().value()).isEqualTo(401);
        assertThat(register(newEmail(), code).getStatusCode().value()).isEqualTo(401);
        assertThat(passwordLogin(email, PASSWORD)).isEqualTo(401);

        assertThat(register(email, code).getStatusCode().value()).isEqualTo(201);
        assertThat(passwordLogin(email, PASSWORD)).isEqualTo(200);
    }

    @Test
    void signUpCodeForARegisteredAddressSendsANoticeWithoutACode() {
        String email = signUp();
        jdbc.update("UPDATE email_otp_tokens SET created_at = created_at - INTERVAL 61 SECOND WHERE email = ?", email);

        assertThat(requestCode(email, "REGISTER").getStatusCode().value()).isEqualTo(200);

        assertThat(SENT).hasSize(1);
        assertThat(SENT.get(0).subject()).contains("already have");
        assertThat(CODE.matcher(SENT.get(0).text()).find()).isFalse();
    }

    /** The session a code was asked for from, by address: what a browser's cookie does. */
    private final Map<String, String> browsers = new HashMap<>();

    private ResponseEntity<JsonNode> post(String path, Object body) {
        boolean usesCode = !path.equals("/api/auth/login");
        String email = body instanceof Map<?, ?> map ? String.valueOf(map.get("email")).toLowerCase() : "";
        HttpHeaders headers = new HttpHeaders();
        if (usesCode && browsers.containsKey(email)) {
            headers.add(HttpHeaders.COOKIE, browsers.get(email));
        }
        ResponseEntity<JsonNode> res = rest.postForEntity(path, new HttpEntity<>(body, headers), JsonNode.class);
        String cookie = res.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
        if (path.equals("/api/auth/otp/request") && cookie != null) {
            browsers.put(email, cookie.split(";", 2)[0]);
        }
        return res;
    }

    private ResponseEntity<JsonNode> requestCode(String email, String purpose) {
        return post("/api/auth/otp/request", Map.of("email", email, "purpose", purpose));
    }

    private String lastCode() {
        Matcher m = CODE.matcher(SENT.get(SENT.size() - 1).text());
        assertThat(m.find()).isTrue();
        return m.group(1);
    }

    private static String wrong(String code) {
        return code.equals("000000") ? "111111" : "000000";
    }

    private ResponseEntity<JsonNode> otpLogin(String email, String code) {
        return post("/api/auth/otp/login", Map.of("email", email, "otp", code));
    }

    private int passwordLogin(String email, String password) {
        return post("/api/auth/login", Map.of("email", email, "password", password)).getStatusCode().value();
    }

    private static HttpHeaders session(ResponseEntity<JsonNode> login) {
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.COOKIE, login.getHeaders().getFirst(HttpHeaders.SET_COOKIE).split(";", 2)[0]);
        headers.add("X-CSRF-Token", login.getBody().get("csrfToken").asText());
        return headers;
    }

    private ResponseEntity<JsonNode> change(String current, String next, HttpHeaders headers) {
        return rest.postForEntity("/api/auth/password/change",
                new HttpEntity<>(Map.of("currentPassword", current, "newPassword", next), headers), JsonNode.class);
    }

    private int me(HttpHeaders headers) {
        return rest.exchange("/api/auth/me", HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class)
                .getStatusCode().value();
    }

    @Test
    void codeSignsInOnceAndOnlyItsHashIsStored() {
        String email = signUp();

        ResponseEntity<JsonNode> sent = requestCode(email.toUpperCase(), "LOGIN");
        assertThat(sent.getStatusCode().value()).isEqualTo(200);
        assertThat(SENT).hasSize(1);
        String code = lastCode();
        assertThat(sent.getBody().toString()).doesNotContain(code);
        assertThat(jdbc.queryForObject("SELECT otp_hash FROM email_otp_tokens WHERE email = ? AND purpose = 'LOGIN'", String.class, email))
                .startsWith("$2").doesNotContain(code);

        ResponseEntity<JsonNode> login = otpLogin(email, code);
        assertThat(login.getStatusCode().value()).isEqualTo(200);
        assertThat(login.getBody().get("email").asText()).isEqualTo(email);
        assertThat(login.getHeaders().getFirst(HttpHeaders.SET_COOKIE)).contains("ESCROW_SESSION=", "HttpOnly");
        assertThat(me(session(login))).isEqualTo(200);

        assertThat(otpLogin(email, code).getBody().get("code").asText()).isEqualTo("INVALID_OTP");
    }

    @Test
    void fiveWrongGuessesKillTheCode() {
        String email = signUp();
        requestCode(email, "LOGIN");
        String code = lastCode();

        for (int i = 0; i < 5; i++) {
            assertThat(otpLogin(email, wrong(code)).getStatusCode().value()).isEqualTo(401);
        }

        assertThat(otpLogin(email, code).getStatusCode().value()).isEqualTo(401);
        assertThat(jdbc.queryForObject("SELECT attempts FROM email_otp_tokens WHERE email = ? AND purpose = 'LOGIN'", Integer.class, email))
                .isEqualTo(5);
    }

    @Test
    void expiredCodeIsRejected() {
        String email = signUp();
        requestCode(email, "LOGIN");
        jdbc.update("UPDATE email_otp_tokens SET expires_at = UTC_TIMESTAMP(6) - INTERVAL 1 SECOND WHERE email = ?",
                email);

        assertThat(otpLogin(email, lastCode()).getBody().get("code").asText()).isEqualTo("INVALID_OTP");
    }

    @Test
    void resendWaitsAMinuteStopsAtFiveAnHourAndReplacesTheOldCode() {
        String email = signUp();
        requestCode(email, "LOGIN");
        String first = lastCode();

        assertThat(requestCode(email, "LOGIN").getStatusCode().value()).isEqualTo(200);
        assertThat(SENT).hasSize(1);

        for (int i = 0; i < 6; i++) {
            jdbc.update("UPDATE email_otp_tokens SET created_at = created_at - INTERVAL 61 SECOND WHERE email = ?",
                    email);
            requestCode(email, "LOGIN");
        }
        assertThat(SENT).hasSize(5);
        if (!first.equals(lastCode())) {
            assertThat(otpLogin(email, first).getStatusCode().value()).isEqualTo(401);
        }
        assertThat(otpLogin(email, lastCode()).getStatusCode().value()).isEqualTo(200);
    }

    @Test
    void unknownAndInactiveAccountsGetTheSameAnswerAndNoEmail() {
        String known = signUp();
        String inactive = signUp();
        jdbc.update("UPDATE users SET active = FALSE WHERE email = ?", inactive);
        JsonNode expected = requestCode(known, "PASSWORD_RESET").getBody();
        SENT.clear();

        for (String email : new String[]{"nobody-" + UUID.randomUUID() + "@example.test", inactive}) {
            ResponseEntity<JsonNode> res = requestCode(email, "PASSWORD_RESET");
            assertThat(res.getStatusCode().value()).isEqualTo(200);
            assertThat(res.getBody()).isEqualTo(expected);
            assertThat(otpLogin(email, "123456").getBody().get("code").asText()).isEqualTo("INVALID_OTP");
        }
        assertThat(SENT).isEmpty();
    }

    @Test
    void forgottenPasswordResetReplacesItAndEndsSessionsAndOtherCodes() {
        String email = signUp();
        HttpHeaders oldSession = session(post("/api/auth/login", Map.of("email", email, "password", PASSWORD)));
        requestCode(email, "LOGIN");
        String loginCode = lastCode();
        requestCode(email, "PASSWORD_RESET");
        String resetCode = lastCode();

        // A code is only good for what it was sent for
        if (!resetCode.equals(loginCode)) {
            assertThat(otpLogin(email, resetCode).getStatusCode().value()).isEqualTo(401);
        }
        assertThat(post("/api/auth/password/reset",
                Map.of("email", email, "otp", resetCode, "newPassword", "short")).getStatusCode().value())
                .isEqualTo(422);
        assertThat(post("/api/auth/password/reset",
                Map.of("email", email, "otp", resetCode, "newPassword", "é".repeat(40))).getStatusCode().value())
                .isEqualTo(422);
        assertThat(post("/api/auth/password/reset",
                Map.of("email", email, "otp", resetCode, "newPassword", NEW_PASSWORD)).getStatusCode().value())
                .isEqualTo(200);

        assertThat(passwordLogin(email, PASSWORD)).isEqualTo(401);
        assertThat(passwordLogin(email, NEW_PASSWORD)).isEqualTo(200);
        assertThat(me(oldSession)).isEqualTo(401);
        assertThat(otpLogin(email, loginCode).getStatusCode().value()).isEqualTo(401);
        assertThat(post("/api/auth/password/reset",
                Map.of("email", email, "otp", resetCode, "newPassword", PASSWORD)).getStatusCode().value())
                .isEqualTo(401);
    }

    @Test
    void changePasswordNeedsTheCurrentOneAndKeepsOnlyThisSession() {
        String email = signUp();
        HttpHeaders here = session(post("/api/auth/login", Map.of("email", email, "password", PASSWORD)));
        HttpHeaders elsewhere = session(post("/api/auth/login", Map.of("email", email, "password", PASSWORD)));

        ResponseEntity<JsonNode> wrong = change("Wrong@12345", NEW_PASSWORD, here);
        assertThat(wrong.getStatusCode().value()).isEqualTo(422);
        assertThat(wrong.getBody().get("code").asText()).isEqualTo("WRONG_PASSWORD");
        assertThat(change(PASSWORD, PASSWORD, here).getBody().get("code").asText()).isEqualTo("PASSWORD_UNCHANGED");
        assertThat(passwordLogin(email, PASSWORD)).isEqualTo(200);

        assertThat(change(PASSWORD, NEW_PASSWORD, here).getStatusCode().value()).isEqualTo(200);
        assertThat(passwordLogin(email, PASSWORD)).isEqualTo(401);
        assertThat(passwordLogin(email, NEW_PASSWORD)).isEqualTo(200);
        assertThat(me(here)).isEqualTo(200);
        assertThat(me(elsewhere)).isEqualTo(401);

        HttpHeaders noCsrf = new HttpHeaders();
        noCsrf.add(HttpHeaders.COOKIE, here.getFirst(HttpHeaders.COOKIE));
        assertThat(change(NEW_PASSWORD, PASSWORD, noCsrf).getStatusCode().value()).isEqualTo(403);
        assertThat(change(NEW_PASSWORD, PASSWORD, new HttpHeaders()).getStatusCode().value()).isEqualTo(401);
    }
}
