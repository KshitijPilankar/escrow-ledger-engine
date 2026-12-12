package com.example.escrow.ledger;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.Types;

@Repository
public class AuditDao {

    private final JdbcTemplate jdbcTemplate;

    public AuditDao(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public void insert(Long actorId,
                       String action,
                       String entityType,
                       long entityId,
                       String fromStatus,
                       String toStatus) {
        jdbcTemplate.update(
                "INSERT INTO audit_log (actor_id, action, entity_type, entity_id, from_status, to_status) " +
                        "VALUES (?, ?, ?, ?, ?, ?)",
                ps -> {
                    if (actorId == null) {
                        ps.setNull(1, Types.BIGINT);
                    } else {
                        ps.setLong(1, actorId);
                    }
                    ps.setString(2, action);
                    ps.setString(3, entityType);
                    ps.setLong(4, entityId);
                    ps.setString(5, fromStatus);
                    ps.setString(6, toStatus);
                });
    }
}
