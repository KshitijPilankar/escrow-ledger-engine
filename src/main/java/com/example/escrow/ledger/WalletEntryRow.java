package com.example.escrow.ledger;

import java.time.Instant;

public record WalletEntryRow(
        long transactionId,
        String transactionType,
        long milestoneId,
        String milestoneTitle,
        long amountPaise,
        Long actorId,
        Instant createdAt
) {
}
