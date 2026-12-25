package com.example.escrow.settings;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Timestamp;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Repository
public class SettingsDao {

    private final JdbcTemplate jdbc;

    public SettingsDao(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public UserSettings find(long userId) {
        List<UserSettings> rows = jdbc.query("SELECT * FROM user_settings WHERE user_id = ?", (rs, n) -> {
            Timestamp updated = rs.getTimestamp("updated_at");
            String last4 = rs.getString("bank_account_last4");
            return new UserSettings(
                    rs.getString("display_name"),
                    rs.getString("phone"),
                    rs.getString("company"),
                    rs.getString("billing_name"),
                    rs.getString("pan"),
                    rs.getString("gstin"),
                    rs.getString("billing_address"),
                    rs.getString("state"),
                    rs.getString("city"),
                    rs.getString("pincode"),
                    rs.getString("payout_method"),
                    rs.getString("upi_id"),
                    rs.getString("bank_account_holder"),
                    rs.getString("bank_name"),
                    last4,
                    last4 != null,
                    rs.getString("bank_ifsc"),
                    rs.getLong("payout_threshold_paise"),
                    rs.getInt("default_review_window_hours"),
                    rs.getBoolean("notify_email"),
                    rs.getBoolean("notify_in_app"),
                    rs.getBoolean("notify_whatsapp"),
                    rs.getBoolean("notify_funded"),
                    rs.getBoolean("notify_submitted"),
                    rs.getBoolean("notify_released"),
                    rs.getBoolean("notify_dispute"),
                    updated.toInstant());
        }, userId);
        return rows.isEmpty() ? UserSettings.defaults() : rows.get(0);
    }

    /** Inserts or updates the given columns; columns left out keep their stored value. */
    public void upsert(long userId, LinkedHashMap<String, Object> columns) {
        String names = String.join(", ", columns.keySet());
        String marks = columns.keySet().stream().map(c -> "?").collect(Collectors.joining(", "));
        String updates = columns.keySet().stream().map(c -> c + " = new." + c).collect(Collectors.joining(", "));
        Object[] params = new Object[columns.size() + 1];
        params[0] = userId;
        int i = 1;
        for (Map.Entry<String, Object> column : columns.entrySet()) {
            params[i++] = column.getValue();
        }
        jdbc.update("INSERT INTO user_settings (user_id, " + names + ") VALUES (?, " + marks + ") AS new "
                + "ON DUPLICATE KEY UPDATE " + updates + ", updated_at = UTC_TIMESTAMP(6)", params);
    }

    public void delete(long userId) {
        jdbc.update("DELETE FROM user_settings WHERE user_id = ?", userId);
    }
}
