package com.example.escrow.security;

import com.example.escrow.domain.User;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.servlet.http.HttpSessionBindingEvent;
import jakarta.servlet.http.HttpSessionBindingListener;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/** Starts the app's signed-in session. Password and Google sign-in both go through here. */
public final class UserSession {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private static final String TRACKER = "ESCROW_SESSION_TRACKER";

    /** Live sessions by user id. Sessions are in this server's memory, so this is too. */
    private static final Map<Long, Set<HttpSession>> LIVE = new ConcurrentHashMap<>();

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
        setRole(session, user);
        session.setAttribute(SessionConstants.USER_NAME, user.getFullName());
        session.setAttribute(SessionConstants.CSRF_TOKEN, csrfToken);
        session.setAttribute(TRACKER, new Tracker(user.getId()));
        return csrfToken;
    }

    /** Applies a role change to every device the user is signed in on. */
    public static void refreshRole(User user) {
        for (HttpSession session : List.copyOf(LIVE.getOrDefault(user.getId(), Set.of()))) {
            try {
                setRole(session, user);
            } catch (IllegalStateException alreadyEnded) {
                // Nothing left to update
            }
        }
    }

    private static void setRole(HttpSession session, User user) {
        session.setAttribute(SessionConstants.USER_ROLE, user.getRole().name());
        session.setAttribute(SessionConstants.NEEDS_ROLE_SELECTION, user.isNeedsRoleSelection());
    }

    /** Signs the user out everywhere. */
    public static void endAll(Long userId) {
        endOthers(userId, null);
    }

    /** Signs the user out everywhere but the session {@code keepId}. */
    public static void endOthers(Long userId, String keepId) {
        for (HttpSession session : List.copyOf(LIVE.getOrDefault(userId, Set.of()))) {
            try {
                if (session.getId().equals(keepId)) {
                    continue;
                }
                session.invalidate();
            } catch (IllegalStateException alreadyEnded) {
                // It expired or was signed out in the meantime
            }
        }
    }

    /** The container calls this when its session starts, and when it ends by sign-out, expiry or endAll. */
    private record Tracker(Long userId) implements HttpSessionBindingListener {

        @Override
        public void valueBound(HttpSessionBindingEvent event) {
            LIVE.compute(userId, (id, sessions) -> {
                Set<HttpSession> live = sessions == null ? ConcurrentHashMap.newKeySet() : sessions;
                live.add(event.getSession());
                return live;
            });
        }

        @Override
        public void valueUnbound(HttpSessionBindingEvent event) {
            String endedId = event.getSession().getId();
            LIVE.computeIfPresent(userId, (id, sessions) -> {
                sessions.removeIf(s -> s.getId().equals(endedId));
                return sessions.isEmpty() ? null : sessions;
            });
        }
    }

    private static String generateCsrfToken() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }
}
