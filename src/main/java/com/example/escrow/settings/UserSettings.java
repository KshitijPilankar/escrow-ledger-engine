package com.example.escrow.settings;

import java.time.Instant;

/** What the API shows. The bank account number never leaves the server: only its last four digits. */
public record UserSettings(
        String displayName,
        String phone,
        String company,
        String billingName,
        String pan,
        String gstin,
        String billingAddress,
        String state,
        String city,
        String pincode,
        String payoutMethod,
        String upiId,
        String bankAccountHolder,
        String bankName,
        String bankAccountLast4,
        boolean hasBankAccount,
        String bankIfsc,
        long payoutThresholdPaise,
        int defaultReviewWindowHours,
        boolean notifyEmail,
        boolean notifyInApp,
        boolean notifyWhatsapp,
        boolean notifyFunded,
        boolean notifySubmitted,
        boolean notifyReleased,
        boolean notifyDispute,
        Instant updatedAt
) {
    public static final long DEFAULT_THRESHOLD_PAISE = 50_000;

    /** A user who has never saved. {@code updatedAt} is null. */
    public static UserSettings defaults() {
        return new UserSettings(null, null, null, null, null, null, null, null, null, null,
                "UPI", null, null, null, null, false, null, DEFAULT_THRESHOLD_PAISE, 72,
                true, true, false, true, true, true, true, null);
    }
}
