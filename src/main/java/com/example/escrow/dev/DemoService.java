package com.example.escrow.dev;

import com.example.escrow.aop.AuditContext;
import com.example.escrow.aop.Audited;
import com.example.escrow.aop.RetryOnDeadlock;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.domain.UserRole;
import com.example.escrow.ledger.MilestoneDao;
import com.example.escrow.web.ApiException;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("dev")
public class DemoService {

    private final MilestoneDao milestoneDao;
    private final JdbcTemplate jdbcTemplate;

    public DemoService(MilestoneDao milestoneDao, JdbcTemplate jdbcTemplate) {
        this.milestoneDao = milestoneDao;
        this.jdbcTemplate = jdbcTemplate;
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "DEMO_EXPIRE", entityType = "MILESTONE")
    public void expireMilestone(long adminId, UserRole role, long milestoneId, String deadline) {
        if (role != UserRole.ADMIN) {
            throw ApiException.forbidden("FORBIDDEN", "Only ADMIN can use the demo fast-forward endpoint");
        }
        if (!"REVIEW".equals(deadline) && !"DUE".equals(deadline)) {
            throw ApiException.unprocessable("INVALID_INPUT", "deadline must be REVIEW or DUE");
        }

        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);

        if ("REVIEW".equals(deadline)) {
            if (milestone.status() != MilestoneStatus.SUBMITTED) {
                throw ApiException.conflict(
                        "INVALID_TRANSITION",
                        "REVIEW fast-forward requires SUBMITTED status (current: " + milestone.status() + ")");
            }
            jdbcTemplate.update(
                    "UPDATE milestones SET review_deadline = TIMESTAMPADD(SECOND, -1, UTC_TIMESTAMP(6)), " +
                            "version = version + 1 WHERE id = ?",
                    milestoneId);
        } else {
            if (milestone.status() != MilestoneStatus.FUNDED) {
                throw ApiException.conflict(
                        "INVALID_TRANSITION",
                        "DUE fast-forward requires FUNDED status (current: " + milestone.status() + ")");
            }
            jdbcTemplate.update(
                    "UPDATE milestones SET due_at = TIMESTAMPADD(SECOND, -1, TIMESTAMPADD(HOUR, -48, UTC_TIMESTAMP(6))), " +
                            "version = version + 1 WHERE id = ?",
                    milestoneId);
        }

        AuditContext.record(adminId, milestoneId, milestone.status().name(), milestone.status().name());
    }
}
