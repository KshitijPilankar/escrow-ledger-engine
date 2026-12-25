package com.example.escrow.ledger;

import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.web.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;

@Repository
public class MilestoneDao {

    public record LockedContract(
            long id,
            long clientId,
            long freelancerId,
            String title,
            ContractStatus status,
            int reviewWindowHours
    ) {
    }

    public record LockedMilestone(
            long id,
            long contractId,
            int seq,
            String title,
            String description,
            long amountPaise,
            MilestoneStatus status,
            Instant dueAt,
            Instant reviewDeadline,
            int revisionCount,
            Instant createdAt
    ) {
    }

    private static final RowMapper<LockedContract> CONTRACT_MAPPER = (rs, rowNum) -> new LockedContract(
            rs.getLong("id"),
            rs.getLong("client_id"),
            rs.getLong("freelancer_id"),
            rs.getString("title"),
            ContractStatus.valueOf(rs.getString("status")),
            rs.getInt("review_window_hours"));

    private static final RowMapper<LockedMilestone> MILESTONE_MAPPER = MilestoneDao::mapMilestone;

    private final JdbcTemplate jdbcTemplate;

    public MilestoneDao(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public long findContractIdForMilestone(long milestoneId) {
        List<Long> ids = jdbcTemplate.query(
                "SELECT contract_id FROM milestones WHERE id = ?",
                (rs, rowNum) -> rs.getLong("contract_id"),
                milestoneId);
        if (ids.isEmpty()) {
            throw ApiException.notFound("MILESTONE_NOT_FOUND", "Milestone not found");
        }
        return ids.get(0);
    }

    public long findContractClientId(long contractId) {
        return jdbcTemplate.queryForObject("SELECT client_id FROM contracts WHERE id = ?", Long.class, contractId);
    }

    public ContractStatus findContractStatus(long contractId) {
        return ContractStatus.valueOf(
                jdbcTemplate.queryForObject("SELECT status FROM contracts WHERE id = ?", String.class, contractId));
    }

    public LockedContract lockContract(long contractId) {
        List<LockedContract> rows = jdbcTemplate.query(
                "SELECT id, client_id, freelancer_id, title, status, review_window_hours " +
                        "FROM contracts WHERE id = ? FOR UPDATE",
                CONTRACT_MAPPER,
                contractId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("CONTRACT_NOT_FOUND", "Contract not found");
        }
        return rows.get(0);
    }

    public LockedMilestone lockMilestone(long milestoneId) {
        List<LockedMilestone> rows = jdbcTemplate.query(
                "SELECT id, contract_id, seq, title, description, amount_paise, status, " +
                        "due_at, review_deadline, revision_count, created_at " +
                        "FROM milestones WHERE id = ? FOR UPDATE",
                MILESTONE_MAPPER,
                milestoneId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("MILESTONE_NOT_FOUND", "Milestone not found");
        }
        return rows.get(0);
    }

    public LockedMilestone findMilestoneById(long milestoneId) {
        List<LockedMilestone> rows = jdbcTemplate.query(
                "SELECT id, contract_id, seq, title, description, amount_paise, status, " +
                        "due_at, review_deadline, revision_count, created_at " +
                        "FROM milestones WHERE id = ?",
                MILESTONE_MAPPER,
                milestoneId);
        if (rows.isEmpty()) {
            throw ApiException.notFound("MILESTONE_NOT_FOUND", "Milestone not found");
        }
        return rows.get(0);
    }

    public void updateMilestoneStatus(long milestoneId, MilestoneStatus newStatus) {
        int updated = jdbcTemplate.update(
                "UPDATE milestones SET status = ?, version = version + 1 WHERE id = ?",
                newStatus.name(),
                milestoneId);
        if (updated != 1) {
            throw ApiException.notFound("MILESTONE_NOT_FOUND", "Milestone not found");
        }
    }

    public void markSubmitted(long milestoneId, int reviewWindowHours) {
        int updated = jdbcTemplate.update(
                "UPDATE milestones SET status = 'SUBMITTED', " +
                        "review_deadline = TIMESTAMPADD(HOUR, ?, UTC_TIMESTAMP(6)), " +
                        "version = version + 1 WHERE id = ?",
                reviewWindowHours,
                milestoneId);
        if (updated != 1) {
            throw ApiException.notFound("MILESTONE_NOT_FOUND", "Milestone not found");
        }
    }

    public void requestChanges(long milestoneId) {
        int updated = jdbcTemplate.update(
                "UPDATE milestones SET status = 'FUNDED', " +
                        "revision_count = revision_count + 1, " +
                        "review_deadline = NULL, " +
                        "due_at = TIMESTAMPADD(HOUR, 72, GREATEST(due_at, UTC_TIMESTAMP(6))), " +
                        "version = version + 1 WHERE id = ?",
                milestoneId);
        if (updated != 1) {
            throw ApiException.notFound("MILESTONE_NOT_FOUND", "Milestone not found");
        }
    }

    public Instant currentUtcTimestamp() {
        Timestamp ts = jdbcTemplate.queryForObject("SELECT UTC_TIMESTAMP(6)", Timestamp.class);
        if (ts == null) {
            throw new IllegalStateException("Failed to read database UTC timestamp");
        }
        return ts.toInstant();
    }

    public void updateContractStatus(long contractId, ContractStatus newStatus) {
        int updated = jdbcTemplate.update(
                "UPDATE contracts SET status = ?, version = version + 1 WHERE id = ?",
                newStatus.name(),
                contractId);
        if (updated != 1) {
            throw ApiException.notFound("CONTRACT_NOT_FOUND", "Contract not found");
        }
    }

    public List<MilestoneStatus> findMilestoneStatusesByContractId(long contractId) {
        return jdbcTemplate.query(
                "SELECT status FROM milestones WHERE contract_id = ?",
                (rs, rowNum) -> MilestoneStatus.valueOf(rs.getString("status")),
                contractId);
    }

    public List<Long> findExpiredSubmittedMilestoneIds(int limit) {
        return jdbcTemplate.query(
                "SELECT id FROM milestones " +
                        "WHERE status = 'SUBMITTED' AND review_deadline < UTC_TIMESTAMP(6) " +
                        "ORDER BY review_deadline ASC, id ASC LIMIT ?",
                (rs, rowNum) -> rs.getLong("id"),
                limit);
    }

    private static LockedMilestone mapMilestone(ResultSet rs, int rowNum) throws SQLException {
        Timestamp dueTs = rs.getTimestamp("due_at");
        Timestamp reviewTs = rs.getTimestamp("review_deadline");
        Timestamp createdTs = rs.getTimestamp("created_at");
        return new LockedMilestone(
                rs.getLong("id"),
                rs.getLong("contract_id"),
                rs.getInt("seq"),
                rs.getString("title"),
                rs.getString("description"),
                rs.getLong("amount_paise"),
                MilestoneStatus.valueOf(rs.getString("status")),
                dueTs != null ? dueTs.toInstant() : null,
                reviewTs != null ? reviewTs.toInstant() : null,
                rs.getInt("revision_count"),
                createdTs != null ? createdTs.toInstant() : null);
    }
}
