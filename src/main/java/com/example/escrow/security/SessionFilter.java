package com.example.escrow.security;

import com.example.escrow.web.ErrorResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Set;

public class SessionFilter extends OncePerRequestFilter {

    private static final Set<String> STATE_CHANGING_METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");

    private final ObjectMapper objectMapper;

    public SessionFilter(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        String path = RequestPaths.of(request);

        if (!path.startsWith("/api/")) {
            filterChain.doFilter(request, response);
            return;
        }

        // Razorpay calls the webhook from its own servers; its signature is checked instead
        if ("/api/auth/register".equals(path) || "/api/auth/login".equals(path)
                || "/api/webhooks/razorpay".equals(path)
                // Signed out by definition; EmailOtpService decides who gets in
                || "/api/auth/otp/request".equals(path) || "/api/auth/otp/login".equals(path)
                || "/api/auth/password/reset".equals(path)
                // Takes a role, never a password, and is a 404 while the demo is off
                || "/api/auth/demo".equals(path)
                // Public so the signed-out pages can say whether payments are simulated or Razorpay
                || ("/api/payments/razorpay/config".equals(path) && "GET".equals(request.getMethod()))) {
            filterChain.doFilter(request, response);
            return;
        }

        HttpSession session = request.getSession(false);
        Long userId = session != null ? (Long) session.getAttribute(SessionConstants.USER_ID) : null;

        if ("/api/auth/logout".equals(path)) {
            if (userId != null && isStateChanging(request) && !isCsrfValid(request, session)) {
                writeError(response, HttpStatus.FORBIDDEN, "CSRF_INVALID", "Missing or invalid CSRF token");
                return;
            }
            filterChain.doFilter(request, response);
            return;
        }

        if (userId == null) {
            writeError(response, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Authentication required");
            return;
        }

        if (isStateChanging(request) && !isCsrfValid(request, session)) {
            writeError(response, HttpStatus.FORBIDDEN, "CSRF_INVALID", "Missing or invalid CSRF token");
            return;
        }

        // Otherwise someone could create contracts as the placeholder CLIENT and then become a FREELANCER
        if (!path.startsWith("/api/auth/")
                && Boolean.TRUE.equals(session.getAttribute(SessionConstants.NEEDS_ROLE_SELECTION))) {
            writeError(response, HttpStatus.FORBIDDEN, "ROLE_SELECTION_REQUIRED", "Choose Client or Freelancer first");
            return;
        }

        filterChain.doFilter(request, response);
    }

    private boolean isStateChanging(HttpServletRequest request) {
        return STATE_CHANGING_METHODS.contains(request.getMethod());
    }

    private boolean isCsrfValid(HttpServletRequest request, HttpSession session) {
        String expected = (String) session.getAttribute(SessionConstants.CSRF_TOKEN);
        if (expected == null || expected.isEmpty()) {
            return false;
        }
        String provided = request.getHeader(SessionConstants.CSRF_HEADER);
        if (provided == null || provided.isEmpty()) {
            provided = request.getParameter(SessionConstants.CSRF_PARAM);
        }
        if (provided == null || provided.isEmpty()) {
            return false;
        }
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                provided.getBytes(StandardCharsets.UTF_8));
    }

    private void writeError(HttpServletResponse response,
                            HttpStatus status,
                            String code,
                            String message) throws IOException {
        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        objectMapper.writeValue(response.getWriter(), new ErrorResponse(code, message));
    }
}
