package com.example.escrow.scheduler;

import com.example.escrow.ledger.MilestoneDao;
import com.example.escrow.service.EscrowService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.List;

@Component
public class AutoReleaseJob {

    private static final Logger log = LoggerFactory.getLogger(AutoReleaseJob.class);
    private static final int BATCH_SIZE = 50;

    private final MilestoneDao milestoneDao;
    private final EscrowService escrowService;

    public AutoReleaseJob(MilestoneDao milestoneDao, EscrowService escrowService) {
        this.milestoneDao = milestoneDao;
        this.escrowService = escrowService;
    }

    @Scheduled(fixedDelayString = "${escrow.auto-release.fixed-delay-ms:60000}")
    public int runAutoReleaseBatch() {
        List<Long> expiredIds = milestoneDao.findExpiredSubmittedMilestoneIds(BATCH_SIZE);
        int releasedCount = 0;
        for (Long milestoneId : expiredIds) {
            try {
                if (escrowService.autoReleaseMilestone(milestoneId)) {
                    releasedCount++;
                }
            } catch (Exception ex) {
                log.error("Auto-release failed for milestone {}", milestoneId, ex);
            }
        }
        return releasedCount;
    }
}
