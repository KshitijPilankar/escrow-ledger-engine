package com.example.escrow.settings;

import com.example.escrow.web.ApiException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.regex.Pattern;

/** Validates and saves a user's settings. Format rules mirror the Settings page. */
@Service
public class SettingsService {

    private static final Pattern PHONE = Pattern.compile("[6-9]\\d{9}");
    private static final Pattern PAN = Pattern.compile("[A-Z]{5}\\d{4}[A-Z]");
    private static final Pattern GSTIN = Pattern.compile("\\d{2}[A-Z]{5}\\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]");
    private static final Pattern PINCODE = Pattern.compile("[1-9]\\d{5}");
    private static final Pattern UPI = Pattern.compile("[\\w.-]{2,}@[a-zA-Z][a-zA-Z0-9]+");
    private static final Pattern ACCOUNT = Pattern.compile("\\d{9,18}");
    private static final Pattern IFSC = Pattern.compile("[A-Z]{4}0[A-Z0-9]{6}");
    private static final long MAX_THRESHOLD_PAISE = 999_999_900L;
    private static final int MAX_WINDOW_HOURS = 720;

    private final SettingsDao dao;
    private final SettingsCipher cipher;

    public SettingsService(SettingsDao dao, SettingsCipher cipher) {
        this.dao = dao;
        this.cipher = cipher;
    }

    public UserSettings get(long userId) {
        return dao.find(userId);
    }

    @Transactional
    public UserSettings save(long userId, SettingsUpdate in) {
        String pan = format(upper(in.pan()), PAN, "PAN is 5 letters, 4 digits, 1 letter, like ABCDE1234F.");
        String gstin = format(upper(in.gstin()), GSTIN, "GSTIN is 15 characters, like 27ABCDE1234F1Z5.");
        if (pan != null && gstin != null && !gstin.substring(2, 12).equals(pan)) {
            throw invalid("Characters 3 to 12 of a GSTIN are its PAN. These don’t match the PAN.");
        }
        String method = in.payoutMethod() == null ? "UPI" : in.payoutMethod();
        if (!method.equals("UPI") && !method.equals("BANK")) {
            throw invalid("Payout method must be UPI or BANK.");
        }
        long threshold = in.payoutThresholdPaise() == null
                ? UserSettings.DEFAULT_THRESHOLD_PAISE : in.payoutThresholdPaise();
        if (threshold < 0 || threshold > MAX_THRESHOLD_PAISE) {
            throw invalid("The minimum withdrawal is out of range.");
        }
        int window = in.defaultReviewWindowHours() == null ? 72 : in.defaultReviewWindowHours();
        if (window < 1 || window > MAX_WINDOW_HOURS) {
            throw invalid("The review window must be between 1 and " + MAX_WINDOW_HOURS + " hours.");
        }

        LinkedHashMap<String, Object> c = new LinkedHashMap<>();
        c.put("display_name", text(in.displayName(), 80, "Name"));
        c.put("phone", format(clean(in.phone()), PHONE, "Enter a 10-digit Indian mobile number."));
        c.put("company", text(in.company(), 80, "Company"));
        c.put("billing_name", text(in.billingName(), 120, "Billing name"));
        c.put("pan", pan);
        c.put("gstin", gstin);
        c.put("billing_address", text(in.billingAddress(), 160, "Address"));
        c.put("state", text(in.state(), 60, "State"));
        c.put("city", text(in.city(), 60, "City"));
        c.put("pincode", format(clean(in.pincode()), PINCODE, "PIN code is 6 digits and can’t start with 0."));
        c.put("payout_method", method);
        c.put("upi_id", format(text(in.upiId(), 100, "UPI ID"), UPI, "UPI ID looks like name@bank."));
        c.put("bank_account_holder", text(in.bankAccountHolder(), 120, "Account holder name"));
        c.put("bank_name", text(in.bankName(), 80, "Bank name"));
        c.put("bank_ifsc", format(upper(in.bankIfsc()), IFSC, "IFSC is 11 characters, like HDFC0001234."));
        String account = format(clean(in.bankAccountNumber()), ACCOUNT, "Account numbers are 9 to 18 digits.");
        if (account != null) {
            c.put("bank_account_encrypted", cipher.encrypt(userId, account));
            c.put("bank_account_last4", account.substring(account.length() - 4));
        }
        c.put("payout_threshold_paise", threshold);
        c.put("default_review_window_hours", window);
        c.put("notify_email", orElse(in.notifyEmail(), true));
        c.put("notify_in_app", orElse(in.notifyInApp(), true));
        c.put("notify_whatsapp", orElse(in.notifyWhatsapp(), false));
        c.put("notify_funded", orElse(in.notifyFunded(), true));
        c.put("notify_submitted", orElse(in.notifySubmitted(), true));
        c.put("notify_released", orElse(in.notifyReleased(), true));
        c.put("notify_dispute", orElse(in.notifyDispute(), true));
        dao.upsert(userId, c);
        return dao.find(userId);
    }

    public void reset(long userId) {
        dao.delete(userId);
    }

    private static boolean orElse(Boolean value, boolean fallback) {
        return value == null ? fallback : value;
    }

    private static String clean(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }

    private static String upper(String value) {
        String v = clean(value);
        return v == null ? null : v.toUpperCase(java.util.Locale.ROOT);
    }

    private static String text(String value, int max, String field) {
        String v = clean(value);
        if (v != null && v.length() > max) {
            throw invalid(field + " must be at most " + max + " characters.");
        }
        return v;
    }

    private static String format(String value, Pattern pattern, String message) {
        if (value != null && !pattern.matcher(value).matches()) {
            throw invalid(message);
        }
        return value;
    }

    private static ApiException invalid(String message) {
        return ApiException.unprocessable("VALIDATION_ERROR", message);
    }
}
