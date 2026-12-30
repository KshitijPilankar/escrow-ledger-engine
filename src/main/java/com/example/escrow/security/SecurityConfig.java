package com.example.escrow.security;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.Ordered;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.oauth2.client.web.HttpSessionOAuth2AuthorizedClientRepository;
import org.springframework.security.web.SecurityFilterChain;

import java.time.Clock;

@Configuration
public class SecurityConfig {

    private static final Logger log = LoggerFactory.getLogger(SecurityConfig.class);

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public FilterRegistrationBean<SecurityHeadersFilter> securityHeadersFilterRegistration() {
        FilterRegistrationBean<SecurityHeadersFilter> registration =
                new FilterRegistrationBean<>(new SecurityHeadersFilter());
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
        return registration;
    }

    @Bean
    public FilterRegistrationBean<RateLimitFilter> rateLimitFilterRegistration(
            ObjectMapper objectMapper,
            @Value("${escrow.rate-limit.enabled:true}") boolean enabled,
            @Value("${escrow.rate-limit.login:10}") int login,
            @Value("${escrow.rate-limit.register:5}") int register,
            @Value("${escrow.rate-limit.order:20}") int order,
            @Value("${escrow.rate-limit.upload:20}") int upload,
            @Value("${escrow.rate-limit.otp:5}") int otp,
            @Value("${escrow.rate-limit.password-change:5}") int passwordChange,
            @Value("${escrow.rate-limit.contract:10}") int contract,
            @Value("${escrow.rate-limit.otp-daily:40}") int otpDaily) {
        FilterRegistrationBean<RateLimitFilter> registration = new FilterRegistrationBean<>(new RateLimitFilter(
                new RateLimitFilter.Limits(login, register, order, upload, otp, passwordChange, contract, otpDaily),
                objectMapper, Clock.systemUTC()));
        registration.setEnabled(enabled);
        // Just after the session filter
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 11);
        return registration;
    }

    @Bean
    public FilterRegistrationBean<SessionFilter> sessionFilterRegistration(ObjectMapper objectMapper) {
        FilterRegistrationBean<SessionFilter> registration = new FilterRegistrationBean<>();
        registration.setFilter(new SessionFilter(objectMapper));
        registration.addUrlPatterns("/*");
        registration.setOrder(Ordered.HIGHEST_PRECEDENCE + 10);
        return registration;
    }

    /**
     * Spring Security handles the two Google sign-in URLs and nothing else: {@link SessionFilter} still guards
     * {@code /api/**}. This bean must exist even without credentials, because Spring Boot's default chain
     * would otherwise lock every page.
     */
    @Bean
    public SecurityFilterChain oauth2FilterChain(
            HttpSecurity http,
            OAuth2SuccessHandler successHandler,
            @Value("${escrow.oauth2.google.client-id:}") String clientId,
            @Value("${escrow.oauth2.google.client-secret:}") String clientSecret,
            @Value("${escrow.oauth2.google.scopes}") String[] scopes,
            @Value("${escrow.oauth2.google.redirect-uri}") String redirectUri) throws Exception {
        http.securityMatcher("/oauth2/authorization/**", "/login/oauth2/code/**")
                // Google's callback is protected by the OAuth state parameter instead
                .csrf(AbstractHttpConfigurer::disable)
                .logout(AbstractHttpConfigurer::disable)
                .requestCache(AbstractHttpConfigurer::disable)
                .authorizeHttpRequests(auth -> auth.anyRequest().denyAll())
                // Only reached when the OAuth filters did not answer, such as when Google sign-in is off
                .exceptionHandling(e -> e.authenticationEntryPoint((request, response, ex) ->
                        response.sendRedirect(request.getContextPath() + OAuth2SuccessHandler.FAILURE_URL)));

        if (clientId.isBlank() || clientSecret.isBlank()) {
            log.warn("Google sign-in is off: GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET is not set");
            return http.build();
        }

        ClientRegistration google = CommonOAuth2Provider.GOOGLE.getBuilder("google")
                .clientId(clientId.trim())
                .clientSecret(clientSecret.trim())
                .scope(scopes)
                .redirectUri(redirectUri)
                .build();
        http.oauth2Login(oauth -> oauth
                .loginPage("/app/login")
                .clientRegistrationRepository(new InMemoryClientRegistrationRepository(google))
                // Google's tokens are not used after sign-in: they go away with the pre-login session
                .authorizedClientRepository(new HttpSessionOAuth2AuthorizedClientRepository())
                .successHandler(successHandler)
                .failureHandler((request, response, ex) -> {
                    log.warn("Google sign-in failed: {}", ex.getMessage());
                    response.sendRedirect(request.getContextPath() + OAuth2SuccessHandler.FAILURE_URL);
                }));
        return http.build();
    }
}
