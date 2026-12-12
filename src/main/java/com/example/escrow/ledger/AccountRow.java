package com.example.escrow.ledger;

public record AccountRow(
        long id,
        AccountType type,
        Long userId,
        Long milestoneId,
        long balancePaise
) {
}
