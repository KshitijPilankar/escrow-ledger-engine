package com.example.escrow.ledger;

import com.example.escrow.web.ApiException;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Collections;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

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

    public record OpenDisputeView(
            long id,
            long milestoneId,
            String milestoneTitle,
            String milestoneStatus,
            long amountPaise,
            long contractId,
            String contractTitle,
            String clientName,
            String freelancerName,
            long openedBy,
            String openedByName,
            String reason,
            Instant openedAt,
            Long latestDeliverableId,
            String latestDeliverableName,
            Integer latestDeliverableSizeBytes,
            String latestDeliverableContentType,
            String latestDeliverableSha256,
            Instant latestDeliverableUploadedAt,
            String deliverableUrl,
            String submissionNotes
    ) {
    }

    /** One dispute of a milestone, as shown to its parties, the arbitrator and admins. */
    public record MilestoneDisputeView(
            long id,
            long milestoneId,
            String status,
            String reason,
            String resolution,
            String notes,
            long openedBy,
            String openedByName,
            Instant openedAt,
            Long resolvedBy,
            String resolvedByName,
            Instant resolvedAt,
            Long latestDeliverableId,
            String latestDeliverableName,
            Integer latestDeliverableSizeBytes,
            String latestDeliverableContentType,
            String latestDeliverableSha256,
            Instant latestDeliverableUploadedAt,
            String deliverableUrl,
            String submissionNotes
    ) {
    }

    public record MilestoneParties(long clientId, long freelancerId) {
    }

    /** Metadata of the newest deliverable; never selects the BLOB content. */
    private record LatestDeliverable(Long id, String fileName, Integer sizeBytes, String contentType,
                                     String sha256, Instant uploadedAt, String url, String notes) {
    }

    private static final String LATEST_DELIVERABLE_COLUMNS = """
            del.id AS latest_deliverable_id,
            del.file_name AS latest_deliverable_name,
            del.size_bytes AS latest_deliverable_size,
            del.content_type AS latest_deliverable_type,
            del.sha256 AS latest_deliverable_sha256,
            del.uploaded_at AS latest_deliverable_uploaded_at,
            del.deliverable_url AS deliverable_url,
            del.submission_notes AS submission_notes
            """;

    private static final String LATEST_DELIVERABLE_JOIN = """
            LEFT JOIN deliverables del ON del.id = (
                SELECT MAX(d2.id) FROM deliverables d2 WHERE d2.milestone_id = m.id
            )
            """;

    private static LatestDeliverable mapLatestDeliverable(ResultSet rs) throws SQLException {
        long id = rs.getLong("latest_deliverable_id");
        if (rs.wasNull()) {
            return new LatestDeliverable(null, null, null, null, null, null, null, null);
        }
        Timestamp uploaded = rs.getTimestamp("latest_deliverable_uploaded_at");
        byte[] sha256 = rs.getBytes("latest_deliverable_sha256");
        return new LatestDeliverable(
                id,
                rs.getString("latest_deliverable_name"),
                rs.getObject("latest_deliverable_size", Integer.class),
                rs.getString("latest_deliverable_type"),
                sha256 != null ? HexFormat.of().formatHex(sha256) : null,
                uploaded != null ? uploaded.toInstant() : null,
                rs.getString("deliverable_url"),
                rs.getString("submission_notes"));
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

    public List<OpenDisputeView> findOpenDisputes() {
        String sql = """
                SELECT d.id,
                       d.milestone_id,
                       m.title AS milestone_title,
                       m.status AS milestone_status,
                       m.amount_paise,
                       c.id AS contract_id,
                       c.title AS contract_title,
                       cu.full_name AS client_name,
                       fu.full_name AS freelancer_name,
                       d.opened_by,
                       ou.full_name AS opened_by_name,
                       d.reason,
                       d.opened_at,
                """ + LATEST_DELIVERABLE_COLUMNS + """
                FROM disputes d
                JOIN milestones m ON m.id = d.milestone_id
                JOIN contracts c ON c.id = m.contract_id
                JOIN users cu ON cu.id = c.client_id
                JOIN users fu ON fu.id = c.freelancer_id
                JOIN users ou ON ou.id = d.opened_by
                """ + LATEST_DELIVERABLE_JOIN + """
                WHERE d.status = 'OPEN'
                ORDER BY d.opened_at ASC, d.id ASC
                """;
        return jdbcTemplate.query(sql, (rs, rowNum) -> {
            Timestamp openedTs = rs.getTimestamp("opened_at");
            LatestDeliverable del = mapLatestDeliverable(rs);
            return new OpenDisputeView(
                    rs.getLong("id"),
                    rs.getLong("milestone_id"),
                    rs.getString("milestone_title"),
                    rs.getString("milestone_status"),
                    rs.getLong("amount_paise"),
                    rs.getLong("contract_id"),
                    rs.getString("contract_title"),
                    rs.getString("client_name"),
                    rs.getString("freelancer_name"),
                    rs.getLong("opened_by"),
                    rs.getString("opened_by_name"),
                    rs.getString("reason"),
                    openedTs != null ? openedTs.toInstant() : null,
                    del.id(),
                    del.fileName(),
                    del.sizeBytes(),
                    del.contentType(),
                    del.sha256(),
                    del.uploadedAt(),
                    del.url(),
                    del.notes());
        });
    }

    public MilestoneParties findMilestoneParties(long milestoneId) {
        List<MilestoneParties> rows = jdbcTemplate.query(
                "SELECT c.client_id, c.freelancer_id FROM milestones m " +
                        "JOIN contracts c ON c.id = m.contract_id WHERE m.id = ?",
                (rs, rowNum) -> new MilestoneParties(rs.getLong("client_id"), rs.getLong("freelancer_id")),
                milestoneId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("MILESTONE_NOT_FOUND", "Milestone not found");
        }
        return rows.get(0);
    }

    /** All disputes of a milestone, newest first. */
    public List<MilestoneDisputeView> findByMilestoneId(long milestoneId) {
        String sql = """
                SELECT d.id,
                       d.milestone_id,
                       d.status,
                       d.reason,
                       d.resolution,
                       d.notes,
                       d.opened_by,
                       ou.full_name AS opened_by_name,
                       d.opened_at,
                       d.resolved_by,
                       ru.full_name AS resolved_by_name,
                       d.resolved_at,
                """ + LATEST_DELIVERABLE_COLUMNS + """
                FROM disputes d
                JOIN milestones m ON m.id = d.milestone_id
                JOIN users ou ON ou.id = d.opened_by
                LEFT JOIN users ru ON ru.id = d.resolved_by
                """ + LATEST_DELIVERABLE_JOIN + """
                WHERE d.milestone_id = ?
                ORDER BY d.id DESC
                """;
        return jdbcTemplate.query(sql, (rs, rowNum) -> {
            Timestamp openedTs = rs.getTimestamp("opened_at");
            Timestamp resolvedTs = rs.getTimestamp("resolved_at");
            long resolvedByRaw = rs.getLong("resolved_by");
            Long resolvedBy = rs.wasNull() ? null : resolvedByRaw;
            LatestDeliverable del = mapLatestDeliverable(rs);
            return new MilestoneDisputeView(
                    rs.getLong("id"),
                    rs.getLong("milestone_id"),
                    rs.getString("status"),
                    rs.getString("reason"),
                    rs.getString("resolution"),
                    rs.getString("notes"),
                    rs.getLong("opened_by"),
                    rs.getString("opened_by_name"),
                    openedTs != null ? openedTs.toInstant() : null,
                    resolvedBy,
                    rs.getString("resolved_by_name"),
                    resolvedTs != null ? resolvedTs.toInstant() : null,
                    del.id(),
                    del.fileName(),
                    del.sizeBytes(),
                    del.contentType(),
                    del.sha256(),
                    del.uploadedAt(),
                    del.url(),
                    del.notes());
        }, milestoneId);
    }

    /** Status of the newest dispute per milestone; milestones never disputed are absent. */
    public Map<Long, String> findLatestStatusByMilestoneIds(List<Long> milestoneIds) {
        if (milestoneIds == null || milestoneIds.isEmpty()) {
            return Collections.emptyMap();
        }
        String placeholders = String.join(",", Collections.nCopies(milestoneIds.size(), "?"));
        Map<Long, String> byMilestone = new HashMap<>();
        jdbcTemplate.query(
                "SELECT milestone_id, status FROM disputes WHERE milestone_id IN (" + placeholders + ") ORDER BY id ASC",
                rs -> {
                    byMilestone.put(rs.getLong("milestone_id"), rs.getString("status"));
                },
                milestoneIds.toArray());
        return byMilestone;
    }
}
