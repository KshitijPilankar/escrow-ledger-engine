package com.example.escrow.idempotency;

import com.example.escrow.web.ApiException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;

import java.security.MessageDigest;
import java.util.function.Supplier;

/**
 * Executes a transactional idempotent action and replays stored responses on duplicate keys.
 * Must run outside the inner @Transactional boundary so DuplicateKeyException rolls back
 * the transaction before reading the committed idempotency record.
 */
@Component
public class IdempotentExecutor {

    private final IdempotencyStore idempotencyStore;

    public IdempotentExecutor(IdempotencyStore idempotencyStore) {
        this.idempotencyStore = idempotencyStore;
    }

    public ResponseEntity<String> execute(long userId,
                                          String rawIdemKey,
                                          byte[] requestHash,
                                          Supplier<IdempotencyStore.IdempotentResponse> action) {
        String idemKey = IdempotencyStore.requireValidKey(rawIdemKey);

        for (int attempt = 0; attempt < 2; attempt++) {
            try {
                IdempotencyStore.IdempotentResponse res = action.get();
                return ResponseEntity.status(res.statusCode())
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(res.bodyJson());
            } catch (DuplicateKeyException ex) {
                IdempotencyStore.StoredKey stored = idempotencyStore.findStored(userId, idemKey);
                if (stored == null) {
                    // Concurrent owner rolled back right after our insert failed; retry once.
                    continue;
                }
                if (!MessageDigest.isEqual(stored.requestHash(), requestHash)) {
                    throw ApiException.unprocessable(
                            "IDEMPOTENCY_CONFLICT",
                            "Idempotency key reused with a different request");
                }
                if (stored.responseCode() != null && stored.responseBody() != null) {
                    return ResponseEntity.status(stored.responseCode())
                            .contentType(MediaType.APPLICATION_JSON)
                            .body(stored.responseBody());
                }
                throw ApiException.conflict("IDEMPOTENCY_IN_PROGRESS", "Request with this Idempotency-Key is still in progress");
            }
        }
        throw ApiException.conflict("IDEMPOTENCY_CONFLICT", "Could not complete idempotent request");
    }
}
