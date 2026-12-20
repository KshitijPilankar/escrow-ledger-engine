package com.example.escrow;

import com.example.escrow.security.OAuth2SuccessHandler;
import com.example.escrow.security.SecurityConfig;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.service.AuthService;
import com.example.escrow.web.ErrorResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.Filter;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.AutoConfigurations;
import org.springframework.boot.autoconfigure.security.oauth2.client.servlet.OAuth2ClientAutoConfiguration;
import org.springframework.boot.autoconfigure.security.servlet.SecurityAutoConfiguration;
import org.springframework.boot.autoconfigure.web.servlet.WebMvcAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.runner.WebApplicationContextRunner;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.user.DefaultOAuth2User;
import org.springframework.test.context.ActiveProfiles;

import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class GoogleSignInIntegrationTest {

    private static final String FAILURE = "/app/login?error=oauth";

    @LocalServerPort
    private int port;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private OAuth2SuccessHandler successHandler;

    private final MockHttpServletRequest request = new MockHttpServletRequest();

    private String uniqueEmail(String prefix) {
        return prefix + "-" + UUID.randomUUID() + "@example.test";
    }

    /** Runs the handler as if Google had just confirmed this person, and returns the redirect target. */
    private String finishSignIn(String email, Boolean verified, String name) throws Exception {
        Map<String, Object> claims = new HashMap<>(Map.of("sub", "google-123", "email", email));
        claims.put("email_verified", verified);
        claims.put("name", name);
        var principal = new DefaultOAuth2User(AuthorityUtils.createAuthorityList("OAUTH2_USER"), claims, "sub");
        var response = new MockHttpServletResponse();
        successHandler.onAuthenticationSuccess(
                request, response, new OAuth2AuthenticationToken(principal, principal.getAuthorities(), "google"));
        return response.getRedirectedUrl();
    }

    private Object sessionValue(String key) {
        return request.getSession().getAttribute(key);
    }

    private int countUsers(String email) {
        return jdbcTemplate.queryForObject("SELECT COUNT(*) FROM users WHERE email = ?", Integer.class, email);
    }

    private String redirectOf(String path) throws Exception {
        var connection = (HttpURLConnection) URI.create("http://localhost:" + port + path).toURL().openConnection();
        connection.setInstanceFollowRedirects(false);
        assertThat(connection.getResponseCode()).isEqualTo(302);
        return connection.getHeaderField("Location");
    }

    @Test
    void startUrlRedirectsToGoogleWithScopesAndCallback() throws Exception {
        String location = URLDecoder.decode(redirectOf("/oauth2/authorization/google"), StandardCharsets.UTF_8);
        assertThat(location)
                .startsWith("https://accounts.google.com/")
                .contains("client_id=test-client-id")
                .contains("scope=openid profile email")
                .contains("state=")
                .contains("redirect_uri=http://localhost:" + port + "/login/oauth2/code/google");
    }

    @Test
    void cancelledSignInReturnsToLoginWithError() throws Exception {
        assertThat(redirectOf("/login/oauth2/code/google?error=access_denied&state=x")).endsWith(FAILURE);
    }

    @Test
    void firstSignInCreatesClientWithWalletAndReplacesSession() throws Exception {
        String email = uniqueEmail("google");
        MockHttpSession before = (MockHttpSession) request.getSession();

        assertThat(finishSignIn(email.toUpperCase(), true, "Asha Google")).isEqualTo("/app/");

        assertThat(before.isInvalid()).isTrue();
        assertThat(sessionValue(SessionConstants.USER_EMAIL)).isEqualTo(email);
        assertThat(sessionValue(SessionConstants.USER_NAME)).isEqualTo("Asha Google");
        assertThat(sessionValue(SessionConstants.USER_ROLE)).isEqualTo("CLIENT");
        assertThat((String) sessionValue(SessionConstants.CSRF_TOKEN)).isNotBlank();
        Integer wallets = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM accounts WHERE type = 'WALLET' AND user_id = ?",
                Integer.class, sessionValue(SessionConstants.USER_ID));
        assertThat(wallets).isEqualTo(1);

        // Signing in again finds the same account
        Object userId = sessionValue(SessionConstants.USER_ID);
        assertThat(finishSignIn(email, true, "Asha Google")).isEqualTo("/app/");
        assertThat(sessionValue(SessionConstants.USER_ID)).isEqualTo(userId);
        assertThat(countUsers(email)).isEqualTo(1);

        // No password works for an account that Google created
        ResponseEntity<ErrorResponse> login = restTemplate.postForEntity(
                "/api/auth/login", Map.of("email", email, "password", "Secret@123"), ErrorResponse.class);
        assertThat(login.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void existingUserKeepsRoleAndNameButOldPasswordAndSessionsStopWorking() throws Exception {
        String email = uniqueEmail("existing");
        restTemplate.postForEntity("/api/auth/register", Map.of(
                "email", email, "password", "Secret@123", "fullName", "Bob Freelancer", "role", "FREELANCER"), String.class);
        String oldCookie = passwordLogin(email).getHeaders().getFirst(HttpHeaders.SET_COOKIE).split(";", 2)[0];
        assertThat(statusOfMe(oldCookie)).isEqualTo(HttpStatus.OK);

        assertThat(finishSignIn(email, true, "Other Name")).isEqualTo("/app/");

        assertThat(sessionValue(SessionConstants.USER_ROLE)).isEqualTo("FREELANCER");
        assertThat(sessionValue(SessionConstants.USER_NAME)).isEqualTo("Bob Freelancer");
        assertThat(passwordLogin(email).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(statusOfMe(oldCookie)).isEqualTo(HttpStatus.UNAUTHORIZED);

        // Later Google sign-ins leave the user's other devices signed in
        MockHttpSession firstDevice = (MockHttpSession) request.getSession();
        request.setSession(new MockHttpSession());
        assertThat(finishSignIn(email, true, "Other Name")).isEqualTo("/app/");
        assertThat(firstDevice.isInvalid()).isFalse();
    }

    private ResponseEntity<String> passwordLogin(String email) {
        return restTemplate.postForEntity(
                "/api/auth/login", Map.of("email", email, "password", "Secret@123"), String.class);
    }

    private HttpStatusCode statusOfMe(String cookie) {
        HttpHeaders headers = new HttpHeaders();
        headers.add(HttpHeaders.COOKIE, cookie);
        return restTemplate.exchange("/api/auth/me", HttpMethod.GET, new HttpEntity<>(headers), String.class).getStatusCode();
    }

    @Test
    void missingOrOverlongGoogleNameStillCreatesAccount() throws Exception {
        String email = uniqueEmail("noname");
        assertThat(finishSignIn(email, true, null)).isEqualTo("/app/");
        assertThat(sessionValue(SessionConstants.USER_NAME)).isEqualTo(email.substring(0, email.indexOf('@')));

        assertThat(finishSignIn(uniqueEmail("long"), true, "x".repeat(200))).isEqualTo("/app/");
        assertThat((String) sessionValue(SessionConstants.USER_NAME)).hasSize(120);
    }

    @Test
    void unverifiedEmailAndInactiveUserAreRefused() throws Exception {
        String email = uniqueEmail("unverified");
        assertThat(finishSignIn(email, false, "Mallory")).isEqualTo(FAILURE);
        assertThat(finishSignIn(email, null, "Mallory")).isEqualTo(FAILURE);
        assertThat(countUsers(email)).isZero();

        assertThat(finishSignIn(email, true, "Real Owner")).isEqualTo("/app/");
        jdbcTemplate.update("UPDATE users SET active = FALSE WHERE email = ?", email);
        request.getSession().invalidate();
        assertThat(finishSignIn(email, true, "Real Owner")).isEqualTo(FAILURE);
        assertThat(request.getSession(false)).isNull();
    }

    @Test
    void blankCredentialsStartCleanlyAndSendUsersBackToLogin() {
        new WebApplicationContextRunner()
                .withConfiguration(AutoConfigurations.of(
                        WebMvcAutoConfiguration.class, SecurityAutoConfiguration.class, OAuth2ClientAutoConfiguration.class))
                .withUserConfiguration(SecurityConfig.class)
                .withBean(ObjectMapper.class)
                .withBean(OAuth2SuccessHandler.class, () -> new OAuth2SuccessHandler(mock(AuthService.class)))
                .withPropertyValues(
                        "escrow.oauth2.google.client-id=",
                        "escrow.oauth2.google.client-secret=",
                        "escrow.oauth2.google.scopes=openid,profile,email",
                        "escrow.oauth2.google.redirect-uri={baseUrl}/login/oauth2/code/{registrationId}")
                .run(context -> {
                    assertThat(context).hasNotFailed();
                    Filter security = context.getBean("springSecurityFilterChain", Filter.class);

                    var start = new MockHttpServletRequest("GET", "/oauth2/authorization/google");
                    start.setServletPath("/oauth2/authorization/google");
                    var response = new MockHttpServletResponse();
                    security.doFilter(start, response, new MockFilterChain());
                    assertThat(response.getRedirectedUrl()).isEqualTo(FAILURE);

                    // Every other page passes through untouched
                    var page = new MockHttpServletRequest("GET", "/app/");
                    page.setServletPath("/app/");
                    var passed = new MockFilterChain();
                    security.doFilter(page, new MockHttpServletResponse(), passed);
                    assertThat(passed.getRequest()).isNotNull();
                });
    }
}
