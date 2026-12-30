package com.example.escrow;

import com.example.escrow.mail.EmailMessage;
import com.example.escrow.mail.EmailSender;
import com.example.escrow.security.RateLimitFilter;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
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
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.TestPropertySource;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static org.assertj.core.api.Assertions.assertThat;

/** One test per finding of the security audit. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
@TestPropertySource(properties = {
        "escrow.signup.verify-email=true",
        "escrow.mail.signup-daily-cap=4",
        // The per-address limits are out of the way, so only the limit under test can refuse
        "escrow.rate-limit.enabled=true",
        "escrow.rate-limit.login=1000",
        "escrow.rate-limit.register=1000",
        "escrow.rate-limit.otp=1000",
        "escrow.rate-limit.otp-daily=1000",
        "escrow.rate-limit.contract=1000"
})
@Import(SecurityAuditFixesIntegrationTest.Outbox.class)
class SecurityAuditFixesIntegrationTest {

    private static final String PASSWORD = "Secret@123";
    private static final Pattern CODE = Pattern.compile("(?m)^(\\d{6})$");
    private static final List<EmailMessage> SENT = new CopyOnWriteArrayList<>();

    @TestConfiguration
    static class Outbox {
        @Bean
        @Primary
        EmailSender auditEmailSender() {
            return SENT::add;
        }
    }

    @Autowired
    private TestRestTemplate rest;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void clean() {
        SENT.clear();
        jdbc.update("DELETE FROM email_otp_tokens");
    }

    /** One visitor: keeps its session cookie and CSRF token. */
    private final class Browser {
        private String cookie;
        private String csrf;

        ResponseEntity<JsonNode> post(String path, Object body) {
            HttpHeaders headers = new HttpHeaders();
            if (cookie != null) {
                headers.add(HttpHeaders.COOKIE, cookie);
            }
            if (csrf != null) {
                headers.add("X-CSRF-Token", csrf);
            }
            ResponseEntity<JsonNode> res = rest.postForEntity(path, new HttpEntity<>(body, headers), JsonNode.class);
            String set = res.getHeaders().getFirst(HttpHeaders.SET_COOKIE);
            if (set != null) {
                cookie = set.split(";", 2)[0];
            }
            if (res.getBody() != null && res.getBody().hasNonNull("csrfToken")) {
                csrf = res.getBody().get("csrfToken").asText();
            }
            return res;
        }

        void requestCode(String email, String purpose) {
            assertThat(status(post("/api/auth/otp/request", Map.of("email", email, "purpose", purpose))))
                    .isEqualTo(200);
        }

        ResponseEntity<JsonNode> register(String email, String role, String code) {
            return post("/api/auth/register", Map.of(
                    "email", email, "password", PASSWORD, "fullName", "Audit User", "role", role, "otp", code));
        }

        int login(String email, String password) {
            return status(post("/api/auth/login", Map.of("email", email, "password", password)));
        }
    }

    private static int status(ResponseEntity<?> res) {
        return res.getStatusCode().value();
    }

    private static String newEmail() {
        return "audit-" + UUID.randomUUID() + "@example.test";
    }

    private static String lastCode() {
        Matcher m = CODE.matcher(SENT.get(SENT.size() - 1).text());
        assertThat(m.find()).isTrue();
        return m.group(1);
    }

    private String signUp(String role) {
        String email = newEmail();
        Browser browser = new Browser();
        browser.requestCode(email, "REGISTER");
        assertThat(status(browser.register(email, role, lastCode()))).isEqualTo(201);
        SENT.clear();
        jdbc.update("DELETE FROM email_otp_tokens");
        return email;
    }

    @Test
    void anAccentedLookAlikeAddressDoesNotReachTheAccount() {
        String victim = signUp("CLIENT");
        String lookAlike = victim.replace("@example", "@exámple");
        Browser attacker = new Browser();

        attacker.requestCode(lookAlike, "PASSWORD_RESET");
        attacker.requestCode(lookAlike, "LOGIN");

        assertThat(SENT).isEmpty();
        assertThat(new Browser().login(lookAlike, PASSWORD)).isEqualTo(401);
        assertThat(new Browser().login(victim, PASSWORD)).isEqualTo(200);
    }

    @Test
    void aSignUpCodeForALookAlikeDoesNotProveTheRealAddress() {
        String real = newEmail();
        Browser attacker = new Browser();
        attacker.requestCode(real.replace("@example", "@exámple"), "REGISTER");

        assertThat(status(attacker.register(real, "CLIENT", lastCode()))).isEqualTo(401);
    }

    @Test
    void anotherBrowserCanNeitherSpendNorReplaceACode() {
        String email = signUp("CLIENT");
        Browser owner = new Browser();
        owner.requestCode(email, "LOGIN");
        String code = lastCode();

        Browser outsider = new Browser();
        String wrong = code.equals("000000") ? "111111" : "000000";
        for (int i = 0; i < 6; i++) {
            outsider.post("/api/auth/otp/login", Map.of("email", email, "otp", wrong));
        }
        outsider.requestCode(email, "LOGIN");
        // Even the right code is no use outside the browser that asked for it
        assertThat(status(outsider.post("/api/auth/otp/login", Map.of("email", email, "otp", code)))).isEqualTo(401);

        assertThat(status(owner.post("/api/auth/otp/login", Map.of("email", email, "otp", code)))).isEqualTo(200);
    }

    @Test
    void signUpCodesStopAtTheDailyCapAndOtherCodesDoNot() {
        String member = signUp("CLIENT");
        for (int i = 0; i < 4; i++) {
            new Browser().requestCode(newEmail(), "REGISTER");
        }

        ResponseEntity<JsonNode> refused = new Browser()
                .post("/api/auth/otp/request", Map.of("email", newEmail(), "purpose", "REGISTER"));

        assertThat(status(refused)).isEqualTo(429);
        assertThat(SENT).hasSize(4);
        new Browser().requestCode(member, "PASSWORD_RESET");
        assertThat(SENT).hasSize(5);
    }

    @Test
    void wrongPasswordsStopPasswordSignInButNotTheEmailedCode() {
        String email = signUp("CLIENT");
        String unknown = newEmail();
        for (int i = 0; i < 10; i++) {
            assertThat(new Browser().login(email, "Wrong@12345")).isEqualTo(401);
            assertThat(new Browser().login(unknown, "Wrong@12345")).isEqualTo(401);
        }

        assertThat(new Browser().login(email.toUpperCase(), PASSWORD)).isEqualTo(429);
        assertThat(new Browser().login(unknown, PASSWORD)).isEqualTo(429);

        Browser owner = new Browser();
        owner.requestCode(email, "LOGIN");
        assertThat(status(owner.post("/api/auth/otp/login", Map.of("email", email, "otp", lastCode()))))
                .isEqualTo(200);
    }

    @Test
    void contractsCapTheReviewWindowAndDoNotSayWhoHasAnAccount() {
        String client = signUp("CLIENT");
        String otherClient = signUp("CLIENT");
        String freelancer = signUp("FREELANCER");
        Browser browser = new Browser();
        assertThat(browser.login(client, PASSWORD)).isEqualTo(200);

        assertThat(status(browser.post("/api/contracts",
                Map.of("freelancerEmail", freelancer, "title", "t", "reviewWindowHours", 721)))).isEqualTo(422);
        assertThat(status(browser.post("/api/contracts",
                Map.of("freelancerEmail", freelancer, "title", "t", "reviewWindowHours", 720)))).isEqualTo(201);

        JsonNode nobody = browser.post("/api/contracts", Map.of("freelancerEmail", newEmail(), "title", "t")).getBody();
        JsonNode aClient = browser.post("/api/contracts", Map.of("freelancerEmail", otherClient, "title", "t")).getBody();
        assertThat(aClient).isEqualTo(nobody);
        assertThat(nobody.get("code").asText()).isEqualTo("FREELANCER_NOT_FOUND");
    }

    @Test
    void emailedCodesAlsoHaveADailyLimitPerAddress() throws Exception {
        AtomicLong now = new AtomicLong();
        Clock clock = new Clock() {
            public ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            public Clock withZone(ZoneId zone) {
                return this;
            }

            public Instant instant() {
                return Instant.ofEpochMilli(now.get());
            }
        };
        RateLimitFilter filter = new RateLimitFilter(
                new RateLimitFilter.Limits(9, 9, 9, 9, 9, 9, 9, 2), new ObjectMapper(), clock);

        for (int expected : new int[]{200, 200, 429}) {
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/otp/request");
            request.setServletPath("/api/auth/otp/request");
            MockHttpServletResponse response = new MockHttpServletResponse();
            filter.doFilter(request, response, new MockFilterChain());
            assertThat(response.getStatus()).isEqualTo(expected);
            now.addAndGet(60_000);
        }
    }
}
