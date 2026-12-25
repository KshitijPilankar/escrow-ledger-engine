package com.example.escrow.ledger;

import java.time.Instant;

public record WalletEntryRow(
        long transactionId,
        String transactionType,
        Long milestoneId,
        String milestoneTitle,
        long amountPaise,
        Long actorId,
        Instant createdAt,
        String payoutReference,
        String payoutDestination
) {
}
