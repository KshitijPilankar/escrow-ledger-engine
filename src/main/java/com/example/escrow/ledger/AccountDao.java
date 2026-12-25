package com.example.escrow.ledger;

import com.example.escrow.web.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Repository
public class AccountDao {

    private static final RowMapper<AccountRow> ACCOUNT_MAPPER = AccountDao::mapAccount;

    private final JdbcTemplate jdbcTemplate;

    public AccountDao(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public AccountRow findExternalAccount() {
        List<AccountRow> rows = jdbcTemplate.query(
                "SELECT id, type, user_id, milestone_id, balance_paise FROM accounts WHERE type = 'EXTERNAL'",
                ACCOUNT_MAPPER);
        if (rows.isEmpty()) {
            throw ApiException.notFound("ACCOUNT_NOT_FOUND", "External gateway account not found");
        }
        return rows.get(0);
    }

    public AccountRow findSettlementAccount() {
        List<AccountRow> rows = jdbcTemplate.query(
                "SELECT id, type, user_id, milestone_id, balance_paise FROM accounts WHERE type = 'SETTLEMENT'",
                ACCOUNT_MAPPER);
        if (rows.isEmpty()) {
            throw ApiException.notFound("ACCOUNT_NOT_FOUND", "Payout settlement account not found");
        }
        return rows.get(0);
    }

    public AccountRow findWalletByUserId(long userId) {
        List<AccountRow> rows = jdbcTemplate.query(
                "SELECT id, type, user_id, milestone_id, balance_paise FROM accounts WHERE type = 'WALLET' AND user_id = ?",
                ACCOUNT_MAPPER,
                userId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("WALLET_NOT_FOUND", "Wallet account not found for user");
        }
        return rows.get(0);
    }

    public AccountRow findEscrowByMilestoneId(long milestoneId) {
        List<AccountRow> rows = jdbcTemplate.query(
                "SELECT id, type, user_id, milestone_id, balance_paise FROM accounts WHERE type = 'ESCROW' AND milestone_id = ?",
                ACCOUNT_MAPPER,
                milestoneId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("ESCROW_NOT_FOUND", "Escrow account not found for milestone");
        }
        return rows.get(0);
    }

    /**
     * Locks the requested accounts in strict ascending id order using SELECT ... FOR UPDATE.
     */
    public Map<Long, AccountRow> lockByIdsAscending(long... accountIds) {
        long[] sortedIds = Arrays.stream(accountIds).distinct().sorted().toArray();
        if (sortedIds.length == 0) {
            return Collections.emptyMap();
        }

        String placeholders = String.join(", ", Collections.nCopies(sortedIds.length, "?"));
        String sql = "SELECT id, type, user_id, milestone_id, balance_paise " +
                "FROM accounts WHERE id IN (" + placeholders + ") ORDER BY id ASC FOR UPDATE";

        Object[] params = Arrays.stream(sortedIds).boxed().toArray();
        List<AccountRow> locked = jdbcTemplate.query(sql, ACCOUNT_MAPPER, params);

        Map<Long, AccountRow> result = new LinkedHashMap<>();
        for (AccountRow row : locked) {
            result.put(row.id(), row);
        }
        for (long id : sortedIds) {
            if (!result.containsKey(id)) {
                throw ApiException.notFound("ACCOUNT_NOT_FOUND", "Account not found: " + id);
            }
        }
        return result;
    }

    public void addBalance(long accountId, long deltaPaise) {
        int updated = jdbcTemplate.update(
                "UPDATE accounts SET balance_paise = balance_paise + ? WHERE id = ?",
                deltaPaise,
                accountId);
        if (updated != 1) {
            throw ApiException.notFound("ACCOUNT_NOT_FOUND", "Account not found: " + accountId);
        }
    }

    public List<WalletEntryRow> findWalletEntries(long accountId) {
        String sql = """
                SELECT le.transaction_id,
                       lt.type AS transaction_type,
                       lt.milestone_id,
                       COALESCE(m.title, 'Withdrawal') AS milestone_title,
                       pr.reference_code,
                       pr.destination_summary,
                       le.amount_paise,
                       lt.actor_id,
                       lt.created_at
                FROM ledger_entries le
                JOIN ledger_transactions lt ON lt.id = le.transaction_id
                LEFT JOIN milestones m ON m.id = lt.milestone_id
                LEFT JOIN payout_requests pr ON pr.ledger_transaction_id = lt.id
                WHERE le.account_id = ?
                ORDER BY lt.created_at DESC, lt.id DESC
                """;
        return jdbcTemplate.query(sql, (rs, rowNum) -> {
            long actorRaw = rs.getLong("actor_id");
            Long actorId = rs.wasNull() ? null : actorRaw;
            Timestamp createdTs = rs.getTimestamp("created_at");
            return new WalletEntryRow(
                    rs.getLong("transaction_id"),
                    rs.getString("transaction_type"),
                    rs.getObject("milestone_id", Long.class),
                    rs.getString("milestone_title"),
                    rs.getLong("amount_paise"),
                    actorId,
                    createdTs.toInstant(),
                    rs.getString("reference_code"),
                    rs.getString("destination_summary"));
        }, accountId);
    }

    private static AccountRow mapAccount(ResultSet rs, int rowNum) throws SQLException {
        long userRaw = rs.getLong("user_id");
        Long userId = rs.wasNull() ? null : userRaw;
        long milestoneRaw = rs.getLong("milestone_id");
        Long milestoneId = rs.wasNull() ? null : milestoneRaw;
        return new AccountRow(
                rs.getLong("id"),
                AccountType.valueOf(rs.getString("type")),
                userId,
                milestoneId,
                rs.getLong("balance_paise"));
    }
}
