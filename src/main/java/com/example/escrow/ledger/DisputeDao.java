package com.example.escrow.ledger;

import com.example.escrow.web.ApiException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;

@Repository
public class DisputeDao {

    public record DisputeRow(
            long id,
            long milestoneId,
            long openedBy,
            String reason,
            String status,
            String resolution,
            Long resolvedBy,
            String notes,
            Instant openedAt,
            Instant resolvedAt
    ) {
    }

    private static final RowMapper<DisputeRow> DISPUTE_MAPPER = (rs, rowNum) -> {
        long resolvedByRaw = rs.getLong("resolved_by");
        Long resolvedBy = rs.wasNull() ? null : resolvedByRaw;
        Timestamp openedTs = rs.getTimestamp("opened_at");
        Timestamp resolvedTs = rs.getTimestamp("resolved_at");
        return new DisputeRow(
                rs.getLong("id"),
                rs.getLong("milestone_id"),
                rs.getLong("opened_by"),
                rs.getString("reason"),
                rs.getString("status"),
                rs.getString("resolution"),
                resolvedBy,
                rs.getString("notes"),
                openedTs != null ? openedTs.toInstant() : null,
                resolvedTs != null ? resolvedTs.toInstant() : null);
    };

    private final JdbcTemplate jdbcTemplate;

    public DisputeDao(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public long insertOpenDispute(long milestoneId, long openedBy, String reason) {
        KeyHolder keyHolder = new GeneratedKeyHolder();
        try {
            jdbcTemplate.update(con -> {
                PreparedStatement ps = con.prepareStatement(
                        "INSERT INTO disputes (milestone_id, opened_by, reason, status) VALUES (?, ?, ?, 'OPEN')",
                        Statement.RETURN_GENERATED_KEYS);
                ps.setLong(1, milestoneId);
                ps.setLong(2, openedBy);
                ps.setString(3, reason);
                return ps;
            }, keyHolder);
        } catch (DuplicateKeyException ex) {
            throw ApiException.conflict("DISPUTE_ALREADY_OPEN", "An open dispute already exists for this milestone");
        }
        Number key = keyHolder.getKey();
        if (key == null) {
            throw new IllegalStateException("Failed to obtain generated dispute id");
        }
        return key.longValue();
    }

    public long findMilestoneIdForDispute(long disputeId) {
        List<Long> ids = jdbcTemplate.query(
                "SELECT milestone_id FROM disputes WHERE id = ?",
                (rs, rowNum) -> rs.getLong("milestone_id"),
                disputeId);
        if (ids.isEmpty()) {
            throw ApiException.notFound("DISPUTE_NOT_FOUND", "Dispute not found");
        }
        return ids.get(0);
    }

    public DisputeRow lockDispute(long disputeId) {
        List<DisputeRow> rows = jdbcTemplate.query(
                "SELECT id, milestone_id, opened_by, reason, status, resolution, resolved_by, notes, opened_at, resolved_at " +
                        "FROM disputes WHERE id = ? FOR UPDATE",
                DISPUTE_MAPPER,
                disputeId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("DISPUTE_NOT_FOUND", "Dispute not found");
        }
        return rows.get(0);
    }

    public DisputeRow findById(long disputeId) {
        List<DisputeRow> rows = jdbcTemplate.query(
                "SELECT id, milestone_id, opened_by, reason, status, resolution, resolved_by, notes, opened_at, resolved_at " +
                        "FROM disputes WHERE id = ?",
                DISPUTE_MAPPER,
                disputeId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("DISPUTE_NOT_FOUND", "Dispute not found");
        }
        return rows.get(0);
    }

    public void markResolved(long disputeId, String resolution, long resolvedBy, String notes) {
        int updated = jdbcTemplate.update(
                "UPDATE disputes SET status = 'RESOLVED', resolution = ?, resolved_by = ?, notes = ?, " +
                        "resolved_at = UTC_TIMESTAMP(6) WHERE id = ?",
                resolution,
                resolvedBy,
                notes,
                disputeId);
        if (updated != 1) {
            throw ApiException.notFound("DISPUTE_NOT_FOUND", "Dispute not found");
        }
    }
}
