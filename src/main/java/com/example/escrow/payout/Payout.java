package com.example.escrow.payout;

import java.time.Instant;

public record Payout(
        long id,
        long amountPaise,
        String payoutMethod,
        String destinationSummary,
        String status,
        Long ledgerTransactionId,
        String referenceCode,
        Instant createdAt,
        Instant completedAt
) {
}
