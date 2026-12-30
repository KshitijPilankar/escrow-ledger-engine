package com.example.escrow.otp;

import com.example.escrow.domain.User;
import com.example.escrow.domain.UserRepository;
import com.example.escrow.mail.EmailSender;
import com.example.escrow.web.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.stream.IntStream;

/**
 * Issues and checks the emailed 6-digit codes. Nothing here tells a caller whether an account exists: a request
 * always succeeds, and every failed check is the same error. All times are the database's UTC clock.
 */
@Service
public class EmailOtpService {

    public static final int TTL_MINUTES = 5;
    public static final int MAX_ATTEMPTS = 5;
    static final int COOLDOWN_SECONDS = 60;
    /** Per address: from one machine, from everyone, and in a day. */
    static final int MAX_PER_HOUR_PER_IP = 5;
    static final int MAX_PER_HOUR = 10;
    static final int MAX_PER_DAY = 20;

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private record Token(long id, String hash) {
    }

    /** One server, so an in-memory lock is enough to make two requests for one address take turns. */
    private final Object[] locks = IntStream.range(0, 64).mapToObj(i -> new Object()).toArray();

    private final JdbcTemplate jdbc;
    private final TransactionTemplate transaction;
    private final PasswordEncoder passwordEncoder;
    private final UserRepository users;
    private final EmailSender emailSender;
    /** Compared against when there is no code, so that case takes as long as a wrong one. */
    private final String decoyHash;

    /** Sign-up codes go to addresses nobody has proved, so they get their own share of the mail quota. */
    private final int signUpDailyCap;

    public EmailOtpService(JdbcTemplate jdbc, TransactionTemplate transaction, PasswordEncoder passwordEncoder,
                           UserRepository users, EmailSender emailSender,
                           @Value("${escrow.mail.signup-daily-cap:200}") int signUpDailyCap) {
        this.signUpDailyCap = signUpDailyCap;
        this.jdbc = jdbc;
        this.transaction = transaction;
        this.passwordEncoder = passwordEncoder;
        this.users = users;
        this.emailSender = emailSender;
        this.decoyHash = passwordEncoder.encode("no-code");
    }

    /**
     * Emails a new code, unless this requester got one in the last minute or the address has used up its
     * allowance. Sign-in and reset codes go to active accounts only; sign-up codes to addresses without one, and
     * an active owner is told so instead. Sign-up codes stop for everyone once the day's cap is reached.
     */
    public void request(String email, OtpPurpose purpose, OtpRequester requester) {
        String address = normalize(email);
        // Before the account lookup, so this refusal says nothing about the address
        if (purpose == OtpPurpose.REGISTER && signUpCodesToday() >= signUpDailyCap) {
            throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "RATE_LIMITED",
                    "Sign-up codes are unavailable for now. Try again later.");
        }
        String code = String.format(Locale.ROOT, "%06d", SECURE_RANDOM.nextInt(1_000_000));
        // Hashed before looking the account up: this is the slow step, so every request pays it
        String hash = passwordEncoder.encode(code);

        Optional<User> account = users.findByEmail(address);
        boolean signUp = purpose == OtpPurpose.REGISTER;
        boolean eligible = account.map(User::isActive).orElse(signUp);
        if (!eligible) {
            return;
        }
        boolean issued;
        synchronized (locks[Math.floorMod(address.hashCode(), locks.length)]) {
            issued = Boolean.TRUE.equals(transaction.execute(status -> {
                jdbc.update("DELETE FROM email_otp_tokens WHERE email = ? AND created_at < UTC_TIMESTAMP(6) - INTERVAL 1 DAY",
                        address);
                String lastHour = "created_at > UTC_TIMESTAMP(6) - INTERVAL 1 HOUR";
                boolean tooSoon = count("requester = ? AND created_at > UTC_TIMESTAMP(6) - INTERVAL "
                        + COOLDOWN_SECONDS + " SECOND", address, purpose, requester.id()) > 0;
                if (tooSoon
                        || count("client_ip = ? AND " + lastHour, address, purpose, requester.ip()) >= MAX_PER_HOUR_PER_IP
                        || count(lastHour, address, purpose) >= MAX_PER_HOUR
                        || count("created_at > UTC_TIMESTAMP(6) - INTERVAL 1 DAY", address, purpose) >= MAX_PER_DAY) {
                    return false;
                }
                // Each requester has one working code, so asking again cannot cancel somebody else's
                jdbc.update("UPDATE email_otp_tokens SET used_at = UTC_TIMESTAMP(6) "
                        + "WHERE email = ? AND purpose = ? AND requester = ? AND used_at IS NULL",
                        address, purpose.name(), requester.id());
                jdbc.update("INSERT INTO email_otp_tokens (email, purpose, otp_hash, requester, client_ip, expires_at) "
                        + "VALUES (?, ?, ?, ?, ?, UTC_TIMESTAMP(6) + INTERVAL " + TTL_MINUTES + " MINUTE)",
                        address, purpose.name(), hash, requester.id(), requester.ip());
                return true;
            }));
        }

        if (issued) {
            emailSender.send(signUp && account.isPresent()
                    ? OtpEmail.alreadyRegistered(address)
                    : OtpEmail.compose(address, purpose, code));
        }
    }

    /**
     * Spends one attempt and returns the token id if the code is right. The attempt is committed on its own,
     * so this must not run inside a transaction: a rollback would give the guess back. Call {@link #claim} next.
     */
    public long verify(String email, OtpPurpose purpose, String code, OtpRequester requester) {
        String address = normalize(email);
        List<Token> live = jdbc.query(
                "SELECT id, otp_hash FROM email_otp_tokens WHERE email = ? AND purpose = ? AND used_at IS NULL "
                        + "AND requester = ? AND expires_at > UTC_TIMESTAMP(6) ORDER BY created_at DESC, id DESC LIMIT 1",
                (rs, row) -> new Token(rs.getLong("id"), rs.getString("otp_hash")), address, purpose.name(), requester.id());
        Token token = live.isEmpty() ? null : live.get(0);
        // Counted before it is checked, so parallel guesses cannot exceed the limit
        boolean allowed = token != null && jdbc.update(
                "UPDATE email_otp_tokens SET attempts = attempts + 1 WHERE id = ? AND attempts < ? AND used_at IS NULL",
                token.id(), MAX_ATTEMPTS) == 1;
        boolean matches = passwordEncoder.matches(code, allowed ? token.hash() : decoyHash);
        if (!allowed || !matches) {
            throw invalid();
        }
        return token.id();
    }

    /** Marks a verified code used. Only one of two simultaneous callers gets through. */
    public void claim(long tokenId) {
        if (jdbc.update("UPDATE email_otp_tokens SET used_at = UTC_TIMESTAMP(6) WHERE id = ? AND used_at IS NULL",
                tokenId) != 1) {
            throw invalid();
        }
    }

    /** Cancels every outstanding code for the address. */
    public void invalidateAll(String email) {
        jdbc.update("UPDATE email_otp_tokens SET used_at = UTC_TIMESTAMP(6) WHERE email = ? AND used_at IS NULL",
                normalize(email));
    }

    /** Verifies a sign-in code and returns its account. */
    public User signIn(String email, String code, OtpRequester requester) {
        claim(verify(email, OtpPurpose.LOGIN, code, requester));
        return users.findByEmail(normalize(email))
                .filter(User::isActive)
                .orElseThrow(EmailOtpService::invalid);
    }

    public static ApiException invalid() {
        return ApiException.unauthorized("INVALID_OTP", "That code is wrong or has expired. Request a new one.");
    }

    /** {@code condition} is a constant of this class; its values go in {@code args}. */
    private int count(String condition, String email, OtpPurpose purpose, Object... args) {
        List<Object> values = new ArrayList<>(List.of(email, purpose.name()));
        values.addAll(List.of(args));
        Integer n = jdbc.queryForObject(
                "SELECT COUNT(*) FROM email_otp_tokens WHERE email = ? AND purpose = ? AND " + condition,
                Integer.class, values.toArray());
        return n == null ? 0 : n;
    }

    private int signUpCodesToday() {
        Integer n = jdbc.queryForObject("SELECT COUNT(*) FROM email_otp_tokens WHERE purpose = 'REGISTER' "
                + "AND created_at > UTC_TIMESTAMP(6) - INTERVAL 1 DAY", Integer.class);
        return n == null ? 0 : n;
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
