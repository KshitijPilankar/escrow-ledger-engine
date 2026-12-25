package com.example.escrow.ledger;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Component;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Types;
import java.util.Objects;

/**
 * Append-only double-entry ledger poster.
 * Writes one ledger_transactions row and two balanced ledger_entries rows
 * (debit and credit summing to 0), and updates account balances in the same JDBC transaction.
 */
@Component
public class LedgerPoster {

    private final JdbcTemplate jdbcTemplate;
    private final AccountDao accountDao;

    public LedgerPoster(JdbcTemplate jdbcTemplate, AccountDao accountDao) {
        this.jdbcTemplate = jdbcTemplate;
        this.accountDao = accountDao;
    }

    public long post(LedgerTransactionType type,
                     Long milestoneId,
                     Long actorId,
                     long debitAccountId,
                     long creditAccountId,
                     long amountPaise) {
        if (amountPaise <= 0) {
            throw new IllegalArgumentException("Ledger amount must be positive: " + amountPaise);
        }
        if (debitAccountId == creditAccountId) {
            throw new IllegalArgumentException("Debit and credit accounts must be distinct");
        }

        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(
                    "INSERT INTO ledger_transactions (type, milestone_id, actor_id) VALUES (?, ?, ?)",
                    Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, type.name());
            ps.setObject(2, milestoneId, Types.BIGINT); // null only for a PAYOUT
            if (actorId != null) {
                ps.setLong(3, actorId);
            } else {
                ps.setNull(3, Types.BIGINT);
            }
            return ps;
        }, keyHolder);

        long txId = Objects.requireNonNull(keyHolder.getKey(), "Generated ledger transaction id missing").longValue();

        jdbcTemplate.update(
                "INSERT INTO ledger_entries (transaction_id, account_id, amount_paise) VALUES (?, ?, ?), (?, ?, ?)",
                txId, debitAccountId, -amountPaise,
                txId, creditAccountId, amountPaise);

        accountDao.addBalance(debitAccountId, -amountPaise);
        accountDao.addBalance(creditAccountId, amountPaise);

        return txId;
    }
}
