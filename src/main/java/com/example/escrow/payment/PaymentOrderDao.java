package com.example.escrow.payment;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public class PaymentOrderDao {

    public record PaymentOrder(long id, long milestoneId, long clientId, long amountPaise,
                               RazorpayProperties.Mode mode, String receipt, String razorpayOrderId,
                               String razorpayPaymentId, String status) {
    }

    private static final String SELECT =
            "SELECT id, milestone_id, client_id, amount_paise, mode, receipt, razorpay_order_id, " +
                    "razorpay_payment_id, status FROM payment_orders ";

    private static final RowMapper<PaymentOrder> MAPPER = (rs, rowNum) -> new PaymentOrder(
            rs.getLong("id"),
            rs.getLong("milestone_id"),
            rs.getLong("client_id"),
            rs.getLong("amount_paise"),
            RazorpayProperties.Mode.valueOf(rs.getString("mode")),
            rs.getString("receipt"),
            rs.getString("razorpay_order_id"),
            rs.getString("razorpay_payment_id"),
            rs.getString("status"));

    private final JdbcTemplate jdbc;

    public PaymentOrderDao(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Throws DuplicateKeyException when (client, key) is already taken. */
    public void insert(long milestoneId, long clientId, String idemKey, long amountPaise,
                       RazorpayProperties.Mode mode, String receipt) {
        jdbc.update("INSERT INTO payment_orders (milestone_id, client_id, idem_key, amount_paise, mode, receipt, status) " +
                        "VALUES (?, ?, ?, ?, ?, ?, 'CREATING')",
                milestoneId, clientId, idemKey, amountPaise, mode.name(), receipt);
    }

    public Optional<PaymentOrder> findByKey(long clientId, String idemKey) {
        return first(jdbc.query(SELECT + "WHERE client_id = ? AND idem_key = ?", MAPPER, clientId, idemKey));
    }

    /** An order still waiting for money, so reopening Checkout does not pile up orders. */
    public Optional<PaymentOrder> findOpen(long milestoneId, long clientId, long amountPaise,
                                           RazorpayProperties.Mode mode) {
        return first(jdbc.query(SELECT + "WHERE milestone_id = ? AND client_id = ? AND amount_paise = ? " +
                        "AND mode = ? AND status = 'CREATED' ORDER BY id DESC LIMIT 1",
                MAPPER, milestoneId, clientId, amountPaise, mode.name()));
    }

    public Optional<PaymentOrder> findByRazorpayOrderId(String razorpayOrderId) {
        return first(jdbc.query(SELECT + "WHERE razorpay_order_id = ?", MAPPER, razorpayOrderId));
    }

    public Optional<PaymentOrder> findById(long id) {
        return first(jdbc.query(SELECT + "WHERE id = ?", MAPPER, id));
    }

    public PaymentOrder lock(long id) {
        return jdbc.queryForObject(SELECT + "WHERE id = ? FOR UPDATE", MAPPER, id);
    }

    /** Claims a failed order for another attempt; false when someone else already has. */
    public boolean retry(long id) {
        return jdbc.update("UPDATE payment_orders SET status = 'CREATING', last_error = NULL, " +
                "updated_at = UTC_TIMESTAMP(6) WHERE id = ? AND status = 'FAILED'", id) == 1;
    }

    public void markCreated(long id, String razorpayOrderId) {
        jdbc.update("UPDATE payment_orders SET status = 'CREATED', razorpay_order_id = ?, " +
                "updated_at = UTC_TIMESTAMP(6) WHERE id = ?", razorpayOrderId, id);
    }

    public void markFailed(long id) {
        jdbc.update("UPDATE payment_orders SET status = 'FAILED', updated_at = UTC_TIMESTAMP(6) WHERE id = ?", id);
    }

    public void markPaid(long id, String paymentId, long ledgerTransactionId) {
        jdbc.update("UPDATE payment_orders SET status = 'PAID', razorpay_payment_id = ?, ledger_transaction_id = ?, " +
                "last_error = NULL, updated_at = UTC_TIMESTAMP(6) WHERE id = ?", paymentId, ledgerTransactionId, id);
    }

    public void markRefundPending(long id, String paymentId, String reason) {
        jdbc.update("UPDATE payment_orders SET status = 'REFUND_PENDING', razorpay_payment_id = ?, last_error = ?, " +
                "updated_at = UTC_TIMESTAMP(6) WHERE id = ?", paymentId, truncate(reason), id);
    }

    public void markRefunded(String paymentId) {
        jdbc.update("UPDATE payment_orders SET status = 'REFUNDED', updated_at = UTC_TIMESTAMP(6) " +
                "WHERE razorpay_payment_id = ? AND status = 'REFUND_PENDING'", paymentId);
    }

    /** A failed attempt leaves the order open: Razorpay lets the client pay the same order again. */
    public void recordError(long id, String error) {
        jdbc.update("UPDATE payment_orders SET last_error = ?, updated_at = UTC_TIMESTAMP(6) " +
                "WHERE id = ? AND status = 'CREATED'", truncate(error), id);
    }

    public boolean webhookEventSeen(String eventId) {
        Integer count = jdbc.queryForObject(
                "SELECT COUNT(*) FROM razorpay_webhook_events WHERE event_id = ?", Integer.class, eventId);
        return count != null && count > 0;
    }

    public void recordWebhookEvent(String eventId, String eventType) {
        jdbc.update("INSERT IGNORE INTO razorpay_webhook_events (event_id, event_type) VALUES (?, ?)",
                eventId, eventType);
    }

    private static String truncate(String value) {
        return value == null || value.length() <= 255 ? value : value.substring(0, 255);
    }

    private static Optional<PaymentOrder> first(List<PaymentOrder> rows) {
        return rows.stream().findFirst();
    }
}
