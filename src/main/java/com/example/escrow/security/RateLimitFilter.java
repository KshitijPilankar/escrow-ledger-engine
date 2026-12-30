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
 * Fixed windows, counted in this server's memory: enough for a single instance. Sign-in, registration and emailed
 * codes count per client address; password changes, contracts, orders and uploads per signed-in user. Windows are
 * one minute, and emailed codes have a second, daily one. Runs after
 * {@link SessionFilter}, so anonymous calls to protected routes are refused before they are counted.
 */
public class RateLimitFilter extends OncePerRequestFilter {

    /** Requests allowed per minute, except {@code otpDaily}. */
    public record Limits(int login, int register, int order, int upload, int otp, int passwordChange,
                         int contract, int otpDaily) {
    }

    private static final long WINDOW_MS = 60_000;
    private static final long DAY_MS = 86_400_000;
    private static final int MAX_TRACKED = 10_000;
    private static final Pattern UPLOAD = Pattern.compile("/api/milestones/[^/]+/deliverables/?");

    private record Window(long start, long length, int count) {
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
            String dailyBucket = null;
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
                dailyBucket = "otp-day:" + request.getRemoteAddr();
            } else if ("/api/auth/password/change".equals(path)) {
                bucket = "password:" + caller(request);
                limit = limits.passwordChange();
            } else if ("/api/contracts".equals(path)) {
                // Creating one answers whether an email belongs to a freelancer
                bucket = "contract:" + caller(request);
                limit = limits.contract();
            } else if ("/api/payments/razorpay/order".equals(path)) {
                bucket = "order:" + caller(request);
                limit = limits.order();
            } else if (UPLOAD.matcher(path).matches()) {
                bucket = "upload:" + caller(request);
                limit = limits.upload();
            }
            if (bucket != null) {
                long retryAfterMs = take(bucket, limit, WINDOW_MS);
                if (retryAfterMs == 0 && dailyBucket != null) {
                    retryAfterMs = take(dailyBucket, limits.otpDaily(), DAY_MS);
                }
                if (retryAfterMs > 0) {
                    refuse(response, retryAfterMs);
                    return;
                }
            }
        }
        filterChain.doFilter(request, response);
    }

    /** Zero when the request is allowed, otherwise how long until the window ends. */
    private long take(String bucket, int limit, long length) {
        long now = clock.millis();
        if (windows.size() >= MAX_TRACKED) {
            windows.values().removeIf(w -> now - w.start() >= w.length());
        }
        Window window = windows.compute(bucket, (key, old) ->
                old == null || now - old.start() >= length
                        ? new Window(now, length, 1)
                        : new Window(old.start(), length, Math.min(old.count(), limit) + 1));
        return window.count() > limit ? window.start() + length - now : 0;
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
                new ErrorResponse("RATE_LIMITED", "Too many attempts. Wait a while and try again."));
    }
}
