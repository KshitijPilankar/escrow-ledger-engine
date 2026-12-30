package com.example.escrow.ledger;

import com.example.escrow.web.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.Instant;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Repository
public class DeliverableDao {

    public record DeliverableSummary(
            long id,
            long milestoneId,
            long uploadedBy,
            String fileName,
            String contentType,
            Integer sizeBytes,
            byte[] sha256,
            Instant uploadedAt,
            String deliverableUrl,
            String submissionNotes
    ) {
    }

    public record DeliverableDownload(
            long id,
            long milestoneId,
            long contractId,
            long clientId,
            long freelancerId,
            String fileName,
            String contentType,
            int sizeBytes,
            byte[] sha256,
            byte[] content
    ) {
    }

    private static final RowMapper<DeliverableSummary> SUMMARY_MAPPER = (rs, rowNum) -> {
        Timestamp ts = rs.getTimestamp("uploaded_at");
        return new DeliverableSummary(
                rs.getLong("id"),
                rs.getLong("milestone_id"),
                rs.getLong("uploaded_by"),
                rs.getString("file_name"),
                rs.getString("content_type"),
                rs.getObject("size_bytes", Integer.class),
                rs.getBytes("sha256"),
                ts != null ? ts.toInstant() : null,
                rs.getString("deliverable_url"),
                rs.getString("submission_notes"));
    };

    private final JdbcTemplate jdbcTemplate;

    public DeliverableDao(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public DeliverableSummary insert(long milestoneId,
                                       long uploadedBy,
                                       String fileName,
                                       String contentType,
                                       Integer sizeBytes,
                                       byte[] sha256,
                                       byte[] content,
                                       String deliverableUrl,
                                       String submissionNotes) {
        String sql = """
                INSERT INTO deliverables
                    (milestone_id, uploaded_by, file_name, content_type, size_bytes, sha256, content,
                     deliverable_url, submission_notes)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """;
        KeyHolder keyHolder = new GeneratedKeyHolder();
        jdbcTemplate.update(con -> {
            PreparedStatement ps = con.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            ps.setLong(1, milestoneId);
            ps.setLong(2, uploadedBy);
            ps.setString(3, fileName);
            ps.setString(4, contentType);
            ps.setObject(5, sizeBytes, Types.INTEGER);
            ps.setBytes(6, sha256);
            ps.setBytes(7, content);
            ps.setString(8, deliverableUrl);
            ps.setString(9, submissionNotes);
            return ps;
        }, keyHolder);

        Number key = keyHolder.getKey();
        if (key == null) {
            throw new IllegalStateException("Failed to obtain generated deliverable id");
        }
        return findSummaryById(key.longValue());
    }

    public DeliverableSummary findSummaryById(long deliverableId) {
        List<DeliverableSummary> rows = jdbcTemplate.query(
                "SELECT id, milestone_id, uploaded_by, file_name, content_type, size_bytes, sha256, uploaded_at, " +
                        "deliverable_url, submission_notes FROM deliverables WHERE id = ?",
                SUMMARY_MAPPER,
                deliverableId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("DELIVERABLE_NOT_FOUND", "Deliverable not found");
        }
        return rows.get(0);
    }

    public DeliverableDownload findForDownload(long deliverableId) {
        String sql = """
                SELECT d.id,
                       d.milestone_id,
                       m.contract_id,
                       c.client_id,
                       c.freelancer_id,
                       d.file_name,
                       d.content_type,
                       d.size_bytes,
                       d.sha256,
                       d.content
                FROM deliverables d
                JOIN milestones m ON m.id = d.milestone_id
                JOIN contracts c ON c.id = m.contract_id
                WHERE d.id = ? AND d.content IS NOT NULL
                """;
        List<DeliverableDownload> rows = jdbcTemplate.query(
                sql,
                (rs, rowNum) -> new DeliverableDownload(
                        rs.getLong("id"),
                        rs.getLong("milestone_id"),
                        rs.getLong("contract_id"),
                        rs.getLong("client_id"),
                        rs.getLong("freelancer_id"),
                        rs.getString("file_name"),
                        rs.getString("content_type"),
                        rs.getInt("size_bytes"),
                        rs.getBytes("sha256"),
                        rs.getBytes("content")),
                deliverableId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("DELIVERABLE_NOT_FOUND", "Deliverable not found");
        }
        return rows.get(0);
    }

    public Map<Long, DeliverableSummary> findLatestByMilestoneIds(List<Long> milestoneIds) {
        if (milestoneIds == null || milestoneIds.isEmpty()) {
            return Collections.emptyMap();
        }
        String placeholders = String.join(",", Collections.nCopies(milestoneIds.size(), "?"));
        String sql = """
                SELECT d.id, d.milestone_id, d.uploaded_by, d.file_name, d.content_type, d.size_bytes, d.sha256, d.uploaded_at,
                       d.deliverable_url, d.submission_notes
                FROM deliverables d
                JOIN (
                    SELECT milestone_id, MAX(id) AS max_id
                    FROM deliverables
                    WHERE milestone_id IN (%s)
                    GROUP BY milestone_id
                ) latest ON latest.max_id = d.id
                """.formatted(placeholders);
        List<DeliverableSummary> rows = jdbcTemplate.query(
                sql,
                SUMMARY_MAPPER,
                milestoneIds.toArray());
        Map<Long, DeliverableSummary> byMilestone = new HashMap<>();
        for (DeliverableSummary row : rows) {
            byMilestone.put(row.milestoneId(), row);
        }
        return byMilestone;
    }
}
