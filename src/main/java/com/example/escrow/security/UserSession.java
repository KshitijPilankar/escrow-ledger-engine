package com.example.escrow.security;

import com.example.escrow.domain.User;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

import java.security.SecureRandom;
import java.util.Base64;

/** Starts the app's signed-in session. Password and Google sign-in both go through here. */
public final class UserSession {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private UserSession() {
    }

    /** Replaces any existing session (prevents session fixation) and returns the new CSRF token. */
    public static String start(HttpServletRequest request, User user) {
        HttpSession existing = request.getSession(false);
        if (existing != null) {
            existing.invalidate();
        }
        HttpSession session = request.getSession(true);

        String csrfToken = generateCsrfToken();
        session.setAttribute(SessionConstants.USER_ID, user.getId());
        session.setAttribute(SessionConstants.USER_EMAIL, user.getEmail());
        session.setAttribute(SessionConstants.USER_ROLE, user.getRole().name());
        session.setAttribute(SessionConstants.USER_NAME, user.getFullName());
        session.setAttribute(SessionConstants.CSRF_TOKEN, csrfToken);
        return csrfToken;
    }

    private static String generateCsrfToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
