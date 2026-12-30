package com.example.escrow.service;

import com.example.escrow.domain.User;
import com.example.escrow.domain.UserRepository;
import com.example.escrow.domain.UserRole;
import com.example.escrow.web.ApiException;
import org.springframework.http.HttpStatus;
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
    private final String decoyHash;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JdbcTemplate jdbcTemplate) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jdbcTemplate = jdbcTemplate;
        this.decoyHash = passwordEncoder.encode("no-account");
    }

    @Transactional
    public User register(String email, String rawPassword, String fullName, UserRole role) {
        if (role != UserRole.CLIENT && role != UserRole.FREELANCER) {
            throw ApiException.unprocessable("INVALID_ROLE", "Self-registration is allowed only for CLIENT or FREELANCER");
        }
        PasswordService.requireHashable(rawPassword);
        String normalizedEmail = normalizeEmail(email);
        if (userRepository.existsByEmail(normalizedEmail)) {
            throw ApiException.conflict("EMAIL_EXISTS", "Email is already registered");
        }
        return createUserWithWallet(normalizedEmail, rawPassword, fullName.trim(), role);
    }

    @Transactional(readOnly = true)
    public User authenticate(String email, String rawPassword) {
        String normalizedEmail = normalizeEmail(email);
        User user = userRepository.findByEmail(normalizedEmail).orElse(null);
        // Always one hash comparison, so an unknown address takes as long to refuse as a wrong password
        boolean matches = passwordEncoder.matches(rawPassword, user != null ? user.getPasswordHash() : decoyHash);
        if (user == null || !user.isActive() || !matches) {
            throw ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid email or password");
        }
        return user;
    }

    /** The seeded account behind a demo role. */
    @Transactional(readOnly = true)
    public User demoUser(String email, UserRole role) {
        return userRepository.findByEmail(email)
                .filter(u -> u.isActive() && u.getRole() == role)
                .orElseThrow(() -> ApiException.notFound("DEMO_UNAVAILABLE", "The demo account is not available"));
    }

    /** {@code firstTime}: this sign-in linked Google, so sessions opened with the old password must end. */
    public record GoogleSignIn(User user, boolean firstTime) {
    }

    /**
     * Signs in a Google user, creating a CLIENT account if there is none. The caller must already have checked
     * that Google verified the email. Accounts made before sign-up asked for an emailed code never proved
     * theirs, so an existing password may belong to someone else: the first Google sign-in replaces it with a random one nobody knows.
     */
    @Transactional
    public GoogleSignIn signInWithGoogle(String verifiedEmail, String googleName) {
        String normalizedEmail = normalizeEmail(verifiedEmail);
        User user = userRepository.findByEmail(normalizedEmail)
                .orElseGet(() -> {
                    User created = createUserWithWallet(
                            normalizedEmail, randomPassword(), displayName(googleName, normalizedEmail), UserRole.CLIENT);
                    // CLIENT is only a placeholder until they pick a role
                    created.requireRoleSelection();
                    return created;
                });
        if (!user.isActive()) {
            throw ApiException.unauthorized("ACCOUNT_INACTIVE", "This account is not active");
        }
        boolean firstTime = !user.isGoogleLinked();
        if (firstTime) {
            user.linkGoogle(passwordEncoder.encode(randomPassword()));
        }
        return new GoogleSignIn(user, firstTime);
    }

    /** The one-time Client or Freelancer choice of a new Google account. */
    @Transactional
    public User chooseRole(Long userId, String requestedRole) {
        UserRole role = switch (requestedRole == null ? "" : requestedRole) {
            case "CLIENT" -> UserRole.CLIENT;
            case "FREELANCER" -> UserRole.FREELANCER;
            default -> throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_ROLE", "Role must be CLIENT or FREELANCER");
        };
        if (userRepository.chooseRole(userId, role) == 0) {
            throw ApiException.conflict("ROLE_ALREADY_SELECTED", "The role for this account is already set");
        }
        return userRepository.findById(userId).orElseThrow();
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
