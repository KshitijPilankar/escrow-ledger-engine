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
import java.time.Clock;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

/**
 * Fixed one-minute windows, counted in this server's memory: enough for a single instance. Sign-in, registration
 * and emailed codes count per client address; password changes, orders and uploads per signed-in user. Runs after
 * {@link SessionFilter}, so anonymous calls to protected routes are refused before they are counted.
 */
public class RateLimitFilter extends OncePerRequestFilter {

    /** Requests allowed per minute. */
    public record Limits(int login, int register, int order, int upload, int otp, int passwordChange) {
    }

    private static final long WINDOW_MS = 60_000;
    private static final int MAX_TRACKED = 10_000;
    private static final Pattern UPLOAD = Pattern.compile("/api/milestones/[^/]+/deliverables/?");

    private record Window(long start, int count) {
    }

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final Limits limits;
    private final ObjectMapper objectMapper;
    private final Clock clock;

    public RateLimitFilter(Limits limits, ObjectMapper objectMapper, Clock clock) {
        this.limits = limits;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        if ("POST".equals(request.getMethod())) {
            String path = RequestPaths.of(request);
            String bucket = null;
            int limit = 0;
            // Everything that checks a secret shares the sign-in bucket
            if ("/api/auth/login".equals(path) || "/api/auth/demo".equals(path)
                    || "/api/auth/otp/login".equals(path) || "/api/auth/password/reset".equals(path)) {
                bucket = "login:" + request.getRemoteAddr();
                limit = limits.login();
            } else if ("/api/auth/register".equals(path)) {
                bucket = "register:" + request.getRemoteAddr();
                limit = limits.register();
            } else if ("/api/auth/otp/request".equals(path)) {
                bucket = "otp:" + request.getRemoteAddr();
                limit = limits.otp();
            } else if ("/api/auth/password/change".equals(path)) {
                bucket = "password:" + caller(request);
                limit = limits.passwordChange();
            } else if ("/api/payments/razorpay/order".equals(path)) {
                bucket = "order:" + caller(request);
                limit = limits.order();
            } else if (UPLOAD.matcher(path).matches()) {
                bucket = "upload:" + caller(request);
                limit = limits.upload();
            }
            if (bucket != null) {
                long retryAfterMs = take(bucket, limit);
                if (retryAfterMs > 0) {
                    refuse(response, retryAfterMs);
                    return;
                }
            }
        }
        filterChain.doFilter(request, response);
    }

    /** Zero when the request is allowed, otherwise how long until the window ends. */
    private long take(String bucket, int limit) {
        long now = clock.millis();
        if (windows.size() >= MAX_TRACKED) {
            windows.values().removeIf(w -> now - w.start() >= WINDOW_MS);
        }
        Window window = windows.compute(bucket, (key, old) ->
                old == null || now - old.start() >= WINDOW_MS
                        ? new Window(now, 1)
                        : new Window(old.start(), Math.min(old.count(), limit) + 1));
        return window.count() > limit ? window.start() + WINDOW_MS - now : 0;
    }

    private static String caller(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        Object userId = session != null ? session.getAttribute(SessionConstants.USER_ID) : null;
        return userId != null ? "user:" + userId : request.getRemoteAddr();
    }

    private void refuse(HttpServletResponse response, long retryAfterMs) throws IOException {
        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setHeader("Retry-After", String.valueOf((retryAfterMs + 999) / 1000));
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        objectMapper.writeValue(response.getWriter(),
                new ErrorResponse("RATE_LIMITED", "Too many attempts. Wait a minute and try again."));
    }
}
