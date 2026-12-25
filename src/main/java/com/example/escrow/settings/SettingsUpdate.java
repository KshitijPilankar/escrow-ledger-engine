package com.example.escrow.settings;

/**
 * A full replacement of the saved settings, except the account number: null or blank keeps the one
 * already stored, because the client never receives it back.
 */
public record SettingsUpdate(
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
        String bankAccountNumber,
        String bankIfsc,
        Long payoutThresholdPaise,
        Integer defaultReviewWindowHours,
        Boolean notifyEmail,
        Boolean notifyInApp,
        Boolean notifyWhatsapp,
        Boolean notifyFunded,
        Boolean notifySubmitted,
        Boolean notifyReleased,
        Boolean notifyDispute
) {
    /** Records print every field by default; this one holds tax ids and an account number. */
    @Override
    public String toString() {
        return "SettingsUpdate[redacted]";
    }
}
