package com.example.escrow.service;

import com.example.escrow.domain.User;
import com.example.escrow.domain.UserRepository;
import com.example.escrow.otp.EmailOtpService;
import com.example.escrow.otp.OtpPurpose;
import com.example.escrow.otp.OtpRequester;
import com.example.escrow.web.ApiException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.util.Locale;

/** Replaces a password, either by emailed code or by proving the current one. */
@Service
public class PasswordService {

    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final EmailOtpService otps;
    private final TransactionTemplate transaction;

    public PasswordService(UserRepository users, PasswordEncoder passwordEncoder, EmailOtpService otps,
                           TransactionTemplate transaction) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.otps = otps;
        this.transaction = transaction;
    }

    /** Returns the account id, so the caller can end its sessions. */
    public Long reset(String email, String code, String newPassword, OtpRequester requester) {
        requireHashable(newPassword);
        long tokenId = otps.verify(email, OtpPurpose.PASSWORD_RESET, code, requester);
        String hash = passwordEncoder.encode(newPassword);
        return transaction.execute(status -> {
            otps.claim(tokenId);
            User user = users.findByEmail(email.trim().toLowerCase(Locale.ROOT))
                    .filter(User::isActive)
                    .orElseThrow(EmailOtpService::invalid);
            user.changePassword(hash);
            otps.invalidateAll(user.getEmail());
            return user.getId();
        });
    }

    public void change(Long userId, String currentPassword, String newPassword) {
        requireHashable(newPassword);
        transaction.executeWithoutResult(status -> {
            User user = users.findById(userId)
                    .filter(User::isActive)
                    .orElseThrow(() -> ApiException.unauthorized("UNAUTHORIZED", "Authentication required"));
            // 422, not 401: the session is fine, one field is wrong
            if (bytes(currentPassword) > 72 || !passwordEncoder.matches(currentPassword, user.getPasswordHash())) {
                throw ApiException.unprocessable("WRONG_PASSWORD", "Your current password is not right.");
            }
            if (passwordEncoder.matches(newPassword, user.getPasswordHash())) {
                throw ApiException.unprocessable("PASSWORD_UNCHANGED",
                        "Choose a password that differs from your current one.");
            }
            user.changePassword(passwordEncoder.encode(newPassword));
            otps.invalidateAll(user.getEmail());
        });
    }

    /** BCrypt reads 72 bytes, which is fewer than 72 characters outside plain ASCII. */
    static void requireHashable(String password) {
        if (bytes(password) > 72) {
            throw ApiException.unprocessable("VALIDATION_ERROR",
                    "That password is too long. Use fewer characters, especially emoji or accented letters.");
        }
    }

    private static int bytes(String value) {
        return value.getBytes(StandardCharsets.UTF_8).length;
    }
}
