package com.example.escrow.security;

import com.example.escrow.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.AuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;

/** Turns a finished Google sign-in into the same session that email and password sign-in creates. */
@Component
public class OAuth2SuccessHandler implements AuthenticationSuccessHandler {

    static final String SUCCESS_URL = "/app/";
    static final String FAILURE_URL = "/app/login?error=oauth";

    private static final Logger log = LoggerFactory.getLogger(OAuth2SuccessHandler.class);

    private final AuthService authService;

    public OAuth2SuccessHandler(AuthService authService) {
        this.authService = authService;
    }

    @Override
    public void onAuthenticationSuccess(HttpServletRequest request,
                                        HttpServletResponse response,
                                        Authentication authentication) throws IOException {
        OAuth2User google = (OAuth2User) authentication.getPrincipal();
        String email = google.getAttribute("email");
        // Accounts are matched by email, so an address Google has not verified must never sign anyone in.
        if (email == null || !Boolean.TRUE.equals(google.getAttribute("email_verified"))) {
            log.warn("Google sign-in refused: no verified email");
            response.sendRedirect(request.getContextPath() + FAILURE_URL);
            return;
        }

        AuthService.GoogleSignIn signIn;
        try {
            signIn = authService.signInWithGoogle(email, google.getAttribute("name"));
        } catch (RuntimeException ex) {
            log.warn("Google sign-in failed while loading the account", ex);
            response.sendRedirect(request.getContextPath() + FAILURE_URL);
            return;
        }
        if (signIn.firstTime()) {
            UserSession.endAll(signIn.user().getId());
        }
        UserSession.start(request, signIn.user());
        response.sendRedirect(request.getContextPath() + SUCCESS_URL);
    }
}
