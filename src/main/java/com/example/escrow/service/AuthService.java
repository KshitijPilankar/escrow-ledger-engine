package com.example.escrow.service;

import com.example.escrow.domain.User;
import com.example.escrow.domain.UserRepository;
import com.example.escrow.domain.UserRole;
import com.example.escrow.web.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.util.Base64;
import java.util.Locale;

@Service
public class AuthService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();
    private static final int MAX_NAME_LENGTH = 120;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JdbcTemplate jdbcTemplate;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JdbcTemplate jdbcTemplate) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public User register(String email, String rawPassword, String fullName, UserRole role) {
        if (role != UserRole.CLIENT && role != UserRole.FREELANCER) {
            throw ApiException.unprocessable("INVALID_ROLE", "Self-registration is allowed only for CLIENT or FREELANCER");
        }
        String normalizedEmail = normalizeEmail(email);
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw ApiException.conflict("EMAIL_EXISTS", "Email is already registered");
        }
        return createUserWithWallet(normalizedEmail, rawPassword, fullName.trim(), role);
    }

    @Transactional(readOnly = true)
    public User authenticate(String email, String rawPassword) {
        String normalizedEmail = normalizeEmail(email);
        User user = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid email or password"));
        if (!user.isActive() || !passwordEncoder.matches(rawPassword, user.getPasswordHash())) {
            throw ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid email or password");
        }
        return user;
    }

    /**
     * Signs in a Google user, creating a CLIENT account on first use. The caller must already have checked
     * that Google verified the email. New accounts get a random password nobody knows, so password sign-in
     * simply fails for them.
     */
    @Transactional
    public User findOrCreateGoogleUser(String verifiedEmail, String googleName) {
        String normalizedEmail = normalizeEmail(verifiedEmail);
        User user = userRepository.findByEmail(normalizedEmail)
                .orElseGet(() -> createUserWithWallet(
                        normalizedEmail, randomPassword(), displayName(googleName, normalizedEmail), UserRole.CLIENT));
        if (!user.isActive()) {
            throw ApiException.unauthorized("ACCOUNT_INACTIVE", "This account is not active");
        }
        return user;
    }

    @Transactional
    public void seedUserIfMissing(String email, String rawPassword, String fullName, UserRole role) {
        String normalizedEmail = normalizeEmail(email);
        if (userRepository.existsByEmail(normalizedEmail)) {
            return;
        }
        createUserWithWallet(normalizedEmail, rawPassword, fullName.trim(), role);
    }

    private User createUserWithWallet(String normalizedEmail, String rawPassword, String fullName, UserRole role) {
        String hash = passwordEncoder.encode(rawPassword);
        User user = userRepository.save(new User(normalizedEmail, hash, fullName, role));
        jdbcTemplate.update(
                "INSERT INTO accounts (type, user_id, balance_paise) VALUES ('WALLET', ?, 0)",
                user.getId());
        return user;
    }

    private String randomPassword() {
        byte[] bytes = new byte[32];
        SECURE_RANDOM.nextBytes(bytes);
        return Base64.getEncoder().encodeToString(bytes);
    }

    /** Google may send no name, or one longer than the column. */
    private String displayName(String googleName, String email) {
        String name = googleName == null || googleName.isBlank()
                ? email.substring(0, email.indexOf('@'))
                : googleName.trim();
        return name.length() > MAX_NAME_LENGTH ? name.substring(0, MAX_NAME_LENGTH).trim() : name;
    }

    private String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
