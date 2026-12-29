package com.example.escrow.payment;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.stereotype.Component;

/**
 * Razorpay keys. With none set, funding stays simulated, except in prod where startup fails. With all
 * three set, funding goes through Razorpay. Anything in between stops startup, so a typo cannot silently
 * fall back to free funding.
 */
@Component
public class RazorpayProperties {

    public enum Mode { TEST, LIVE }

    private static final Logger log = LoggerFactory.getLogger(RazorpayProperties.class);

    private final String keyId;
    private final String keySecret;
    private final String webhookSecret;
    private final String apiBaseUrl;

    public RazorpayProperties(@Value("${escrow.razorpay.key-id:}") String keyId,
                              @Value("${escrow.razorpay.key-secret:}") String keySecret,
                              @Value("${escrow.razorpay.webhook-secret:}") String webhookSecret,
                              @Value("${escrow.razorpay.api-base-url:https://api.razorpay.com/v1}") String apiBaseUrl,
                              Environment environment) {
        this.keyId = keyId.trim();
        this.keySecret = keySecret.trim();
        this.webhookSecret = webhookSecret.trim();
        this.apiBaseUrl = apiBaseUrl;

        long set = java.util.stream.Stream.of(this.keyId, this.keySecret, this.webhookSecret)
                .filter(v -> !v.isEmpty())
                .count();
        if (set != 0 && set != 3) {
            throw new IllegalStateException(
                    "Set all of RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and RAZORPAY_WEBHOOK_SECRET, or none of them");
        }
        // Without keys the simulated /fund route creates money, which a deployed app must never do.
        if (!enabled() && environment.acceptsProfiles(Profiles.of("prod"))) {
            throw new IllegalStateException("The prod profile needs RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and "
                    + "RAZORPAY_WEBHOOK_SECRET (test-mode keys work)");
        }
        // The dev profile publishes demo passwords, so it must never take real money.
        if (enabled() && mode() == Mode.LIVE && environment.acceptsProfiles(Profiles.of("dev"))) {
            throw new IllegalStateException("Live Razorpay keys are not allowed with the dev profile");
        }
        log.info("Razorpay: {}", enabled() ? mode() + " mode" : "off, funding is simulated");
    }

    public boolean enabled() {
        return !keyId.isEmpty();
    }

    /** Only a key that says it is a test key counts as one. */
    public Mode mode() {
        return keyId.startsWith("rzp_test_") ? Mode.TEST : Mode.LIVE;
    }

    public String keyId() {
        return keyId;
    }

    public String keySecret() {
        return keySecret;
    }

    public String webhookSecret() {
        return webhookSecret;
    }

    public String apiBaseUrl() {
        return apiBaseUrl;
    }
}
