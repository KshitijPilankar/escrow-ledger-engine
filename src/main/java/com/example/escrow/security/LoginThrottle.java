package com.example.escrow.security;

import com.example.escrow.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Limits wrong passwords per email, however many addresses the guesses come from. Unknown emails count too, so
 * the refusal says nothing about who has an account. Only password sign-in stops: an emailed code still works, so
 * guessing at someone's password does not lock them out. In memory, like {@link RateLimitFilter}.
 */
@Component
public class LoginThrottle {

    private static final long WINDOW_MS = 15 * 60_000;
    private static final int MAX_TRACKED = 10_000;

    private record Window(long start, int count) {
    }

    private final Map<String, Window> windows = new ConcurrentHashMap<>();
    private final Clock clock = Clock.systemUTC();
    private final boolean enabled;
    private final int limit;

    public LoginThrottle(@Value("${escrow.rate-limit.enabled:true}") boolean enabled,
                         @Value("${escrow.rate-limit.login-per-account:10}") int limit) {
        this.enabled = enabled;
        this.limit = limit;
    }

    /** Counted before the password is checked, so parallel guesses cannot exceed the limit. */
    public void attempt(String email) {
        if (!enabled) {
            return;
        }
        long now = clock.millis();
        if (windows.size() >= MAX_TRACKED) {
            windows.values().removeIf(w -> now - w.start() >= WINDOW_MS);
        }
        Window window = windows.compute(key(email), (key, old) ->
                old == null || now - old.start() >= WINDOW_MS
                        ? new Window(now, 1)
                        : new Window(old.start(), Math.min(old.count(), limit) + 1));
        if (window.count() > limit) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED",
                    "Too many wrong passwords. Wait 15 minutes, or sign in with an emailed code.");
        }
    }

    /** After a correct password or a reset. */
    public void clear(String email) {
        windows.remove(key(email));
    }

    private static String key(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
