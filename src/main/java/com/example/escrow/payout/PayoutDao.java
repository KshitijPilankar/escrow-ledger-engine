package com.example.escrow.payout;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.util.List;

@Repository
public class PayoutDao {

    private static final String SELECT = "SELECT id, amount_paise, payout_method, destination_summary, status, "
            + "ledger_transaction_id, reference_code, created_at, completed_at FROM payout_requests ";

    private static final RowMapper<Payout> MAPPER = (rs, n) -> {
        Timestamp completed = rs.getTimestamp("completed_at");
        return new Payout(
                rs.getLong("id"),
                rs.getLong("amount_paise"),
                rs.getString("payout_method"),
                rs.getString("destination_summary"),
                rs.getString("status"),
                rs.getObject("ledger_transaction_id", Long.class),
                rs.getString("reference_code"),
                rs.getTimestamp("created_at").toInstant(),
                completed == null ? null : completed.toInstant());
    };

    private final JdbcTemplate jdbc;

    public PayoutDao(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void insertCompleted(long userId, long amountPaise, String method, String destination,
                                long ledgerTransactionId, String idemKey, String referenceCode) {
        jdbc.update("INSERT INTO payout_requests (user_id, amount_paise, payout_method, destination_summary, status, "
                        + "ledger_transaction_id, idempotency_key, reference_code, completed_at) "
                        + "VALUES (?, ?, ?, ?, 'COMPLETED', ?, ?, ?, UTC_TIMESTAMP(6))",
                userId, amountPaise, method, destination, ledgerTransactionId, idemKey, referenceCode);
    }

    public Payout findByReference(String referenceCode) {
        return jdbc.queryForObject(SELECT + "WHERE reference_code = ?", MAPPER, referenceCode);
    }

    public List<Payout> findByUser(long userId) {
        return jdbc.query(SELECT + "WHERE user_id = ? ORDER BY created_at DESC, id DESC", MAPPER, userId);
    }
}
