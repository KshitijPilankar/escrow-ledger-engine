package com.example.escrow.idempotency;

import com.example.escrow.web.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.List;

@Component
public class IdempotencyStore {

    public record StoredKey(byte[] requestHash, Integer responseCode, String responseBody) {
    }

    public record IdempotentResponse(int statusCode, String bodyJson) {
    }

    private final JdbcTemplate jdbcTemplate;

    public IdempotencyStore(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public static String requireValidKey(String idemKey) {
        if (idemKey == null || idemKey.isBlank()) {
            throw ApiException.unprocessable("MISSING_IDEMPOTENCY_KEY", "Idempotency-Key header is required");
        }
        String trimmed = idemKey.trim();
        if (trimmed.length() > 64) {
            throw ApiException.unprocessable("INVALID_IDEMPOTENCY_KEY", "Idempotency-Key must be at most 64 characters");
        }
        return trimmed;
    }

    public static byte[] sha256(String operation, long targetId, String payload) {
        String normalizedPayload = payload == null ? "" : payload;
        String input = operation + ":" + targetId + ":" + normalizedPayload;
        try {
            return MessageDigest.getInstance("SHA-256").digest(input.getBytes(StandardCharsets.UTF_8));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    /**
     * Inserts the idempotency key inside the active transaction before any business rows are locked.
     * Throws DuplicateKeyException if (user_id, idem_key) already exists.
     */
    public void insertKey(long userId, String idemKey, byte[] requestHash) {
        jdbcTemplate.update(
                "INSERT INTO idempotency_keys (user_id, idem_key, request_hash) VALUES (?, ?, ?)",
                userId,
                idemKey,
                requestHash);
    }

    public void storeResponse(long userId, String idemKey, int responseCode, String responseBodyJson) {
        jdbcTemplate.update(
                "UPDATE idempotency_keys SET response_code = ?, response_body = ? WHERE user_id = ? AND idem_key = ?",
                responseCode,
                responseBodyJson,
                userId,
                idemKey);
    }

    public StoredKey findStored(long userId, String idemKey) {
        List<StoredKey> rows = jdbcTemplate.query(
                "SELECT request_hash, response_code, response_body " +
                        "FROM idempotency_keys WHERE user_id = ? AND idem_key = ?",
                (rs, rowNum) -> {
                    int codeRaw = rs.getInt("response_code");
                    Integer code = rs.wasNull() ? null : codeRaw;
                    return new StoredKey(
                            rs.getBytes("request_hash"),
                            code,
                            rs.getString("response_body"));
                },
                userId,
                idemKey);
        return rows.isEmpty() ? null : rows.get(0);
    }
}
