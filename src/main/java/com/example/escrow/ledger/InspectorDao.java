package com.example.escrow.ledger;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;

@Repository
public class InspectorDao {

    public record LedgerViewRow(
            long transactionId,
            String type,
            Long milestoneId,
            String milestoneTitle,
            Long contractId,
            long debitAccountId,
            String debitAccountType,
            long creditAccountId,
            String creditAccountType,
            long amountPaise,
            Long actorId,
            Instant createdAt,
            String payoutReference,
            String payoutDestination
    ) {
    }

    public record AuditViewRow(
            long id,
            Long actorId,
            String action,
            String entityType,
            long entityId,
            String fromStatus,
            String toStatus,
            Instant createdAt
    ) {
    }

    public record HealthStatus(
            int unbalancedTransactions,
            int mismatchedAccounts,
            boolean healthy
    ) {
    }

    private static final RowMapper<LedgerViewRow> LEDGER_MAPPER = (rs, rowNum) -> {
        long actorRaw = rs.getLong("actor_id");
        Long actorId = rs.wasNull() ? null : actorRaw;
        Timestamp ts = rs.getTimestamp("created_at");
        return new LedgerViewRow(
                rs.getLong("transaction_id"),
                rs.getString("type"),
                rs.getObject("milestone_id", Long.class),
                rs.getString("milestone_title"),
                rs.getObject("contract_id", Long.class),
                rs.getLong("debit_account_id"),
                rs.getString("debit_account_type"),
                rs.getLong("credit_account_id"),
                rs.getString("credit_account_type"),
                rs.getLong("amount_paise"),
                actorId,
                ts != null ? ts.toInstant() : null,
                rs.getString("reference_code"),
                rs.getString("destination_summary"));
    };

    private static final RowMapper<AuditViewRow> AUDIT_MAPPER = (rs, rowNum) -> {
        long actorRaw = rs.getLong("actor_id");
        Long actorId = rs.wasNull() ? null : actorRaw;
        Timestamp ts = rs.getTimestamp("created_at");
        return new AuditViewRow(
                rs.getLong("id"),
                actorId,
                rs.getString("action"),
                rs.getString("entity_type"),
                rs.getLong("entity_id"),
                rs.getString("from_status"),
                rs.getString("to_status"),
                ts != null ? ts.toInstant() : null);
    };

    private static final RowMapper<AccountRow> ACCOUNT_MAPPER = (rs, rowNum) -> {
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
    };

    private final JdbcTemplate jdbcTemplate;

    public InspectorDao(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public List<LedgerViewRow> findAllLedger() {
        String sql = """
                SELECT lt.id AS transaction_id,
                       lt.type,
                       lt.milestone_id,
                       COALESCE(m.title, 'Withdrawal') AS milestone_title,
                       m.contract_id,
                       de.account_id AS debit_account_id,
                       da.type AS debit_account_type,
                       ce.account_id AS credit_account_id,
                       ca.type AS credit_account_type,
                       ce.amount_paise,
                       lt.actor_id,
                       lt.created_at,
                       pr.reference_code,
                       NULL AS destination_summary
                FROM ledger_transactions lt
                LEFT JOIN milestones m ON m.id = lt.milestone_id
                LEFT JOIN payout_requests pr ON pr.ledger_transaction_id = lt.id
                JOIN ledger_entries de ON de.transaction_id = lt.id AND de.amount_paise < 0
                JOIN accounts da ON da.id = de.account_id
                JOIN ledger_entries ce ON ce.transaction_id = lt.id AND ce.amount_paise > 0
                JOIN accounts ca ON ca.id = ce.account_id
                ORDER BY lt.created_at DESC, lt.id DESC
                """;
        return jdbcTemplate.query(sql, LEDGER_MAPPER);
    }

    public List<LedgerViewRow> findPartyLedger(long userId) {
        String sql = """
                SELECT lt.id AS transaction_id,
                       lt.type,
                       lt.milestone_id,
                       COALESCE(m.title, 'Withdrawal') AS milestone_title,
                       m.contract_id,
                       de.account_id AS debit_account_id,
                       da.type AS debit_account_type,
                       ce.account_id AS credit_account_id,
                       ca.type AS credit_account_type,
                       ce.amount_paise,
                       lt.actor_id,
                       lt.created_at,
                       pr.reference_code,
                       pr.destination_summary AS destination_summary
                FROM ledger_transactions lt
                LEFT JOIN milestones m ON m.id = lt.milestone_id
                LEFT JOIN payout_requests pr ON pr.ledger_transaction_id = lt.id
                LEFT JOIN contracts c ON c.id = m.contract_id
                JOIN ledger_entries de ON de.transaction_id = lt.id AND de.amount_paise < 0
                JOIN accounts da ON da.id = de.account_id
                JOIN ledger_entries ce ON ce.transaction_id = lt.id AND ce.amount_paise > 0
                JOIN accounts ca ON ca.id = ce.account_id
                WHERE c.client_id = ? OR c.freelancer_id = ? OR pr.user_id = ?
                ORDER BY lt.created_at DESC, lt.id DESC
                """;
        return jdbcTemplate.query(sql, LEDGER_MAPPER, userId, userId, userId);
    }

    public List<AuditViewRow> findAllAudit() {
        return jdbcTemplate.query(
                "SELECT id, actor_id, action, entity_type, entity_id, from_status, to_status, created_at " +
                        "FROM audit_log ORDER BY created_at DESC, id DESC",
                AUDIT_MAPPER);
    }

    public List<AuditViewRow> findPartyAudit(long userId) {
        String sql = """
                SELECT a.id, a.actor_id, a.action, a.entity_type, a.entity_id, a.from_status, a.to_status, a.created_at
                FROM audit_log a
                WHERE (
                    a.entity_type = 'CONTRACT' AND EXISTS (
                        SELECT 1 FROM contracts c
                        WHERE c.id = a.entity_id AND (c.client_id = ? OR c.freelancer_id = ?)
                    )
                ) OR (
                    a.entity_type = 'MILESTONE' AND EXISTS (
                        SELECT 1 FROM milestones m
                        JOIN contracts c ON c.id = m.contract_id
                        WHERE m.id = a.entity_id AND (c.client_id = ? OR c.freelancer_id = ?)
                    )
                ) OR (
                    a.entity_type = 'DISPUTE' AND EXISTS (
                        SELECT 1 FROM disputes d
                        JOIN milestones m ON m.id = d.milestone_id
                        JOIN contracts c ON c.id = m.contract_id
                        WHERE d.id = a.entity_id AND (c.client_id = ? OR c.freelancer_id = ?)
                    )
                ) OR (a.entity_type = 'PAYOUT' AND a.actor_id = ?)
                ORDER BY a.created_at DESC, a.id DESC
                """;
        return jdbcTemplate.query(sql, AUDIT_MAPPER, userId, userId, userId, userId, userId, userId, userId);
    }

    public List<AccountRow> findAllAccounts() {
        return jdbcTemplate.query(
                "SELECT id, type, user_id, milestone_id, balance_paise FROM accounts ORDER BY id ASC",
                ACCOUNT_MAPPER);
    }

    public List<AccountRow> findPartyAccounts(long userId) {
        String sql = """
                SELECT a.id, a.type, a.user_id, a.milestone_id, a.balance_paise
                FROM accounts a
                WHERE (a.type = 'WALLET' AND a.user_id = ?)
                   OR (a.type = 'ESCROW' AND EXISTS (
                        SELECT 1 FROM milestones m
                        JOIN contracts c ON c.id = m.contract_id
                        WHERE m.id = a.milestone_id AND (c.client_id = ? OR c.freelancer_id = ?)
                   ))
                ORDER BY a.id ASC
                """;
        return jdbcTemplate.query(sql, ACCOUNT_MAPPER, userId, userId, userId);
    }

    public HealthStatus checkHealth() {
        Integer unbalanced = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM (
                  SELECT lt.id
                  FROM ledger_transactions lt
                  JOIN ledger_entries le ON le.transaction_id = lt.id
                  GROUP BY lt.id
                  HAVING SUM(le.amount_paise) <> 0
                ) t
                """, Integer.class);

        Integer mismatched = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM accounts a
                LEFT JOIN (
                  SELECT account_id, SUM(amount_paise) AS entry_sum
                  FROM ledger_entries
                  GROUP BY account_id
                ) s ON s.account_id = a.id
                WHERE a.balance_paise <> COALESCE(s.entry_sum, 0)
                """, Integer.class);

        int u = unbalanced != null ? unbalanced : 0;
        int m = mismatched != null ? mismatched : 0;
        return new HealthStatus(u, m, u == 0 && m == 0);
    }
}
