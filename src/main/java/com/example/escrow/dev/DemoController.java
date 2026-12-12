package com.example.escrow.dev;

import com.example.escrow.domain.UserRole;
import com.example.escrow.ledger.MilestoneDao;
import com.example.escrow.scheduler.AutoReleaseJob;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.service.EscrowService;
import com.example.escrow.web.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.context.annotation.Profile;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Profile("dev")
@RequestMapping("/api/dev/milestones")
public class DemoController {

    public record ExpireRequest(@NotBlank(message = "deadline is required") String deadline) {
    }

    private final DemoService demoService;
    private final AutoReleaseJob autoReleaseJob;
    private final MilestoneDao milestoneDao;

    public DemoController(DemoService demoService,
                          AutoReleaseJob autoReleaseJob,
                          MilestoneDao milestoneDao) {
        this.demoService = demoService;
        this.autoReleaseJob = autoReleaseJob;
        this.milestoneDao = milestoneDao;
    }

    @PostMapping("/{id}/expire")
    public ResponseEntity<EscrowService.MilestoneDto> expire(@PathVariable long id,
                                                             @Valid @RequestBody ExpireRequest req,
                                                             HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        long userId = (Long) session.getAttribute(SessionConstants.USER_ID);
        UserRole role = UserRole.valueOf((String) session.getAttribute(SessionConstants.USER_ROLE));

        demoService.expireMilestone(userId, role, id, req.deadline());

        if ("REVIEW".equals(req.deadline())) {
            autoReleaseJob.runAutoReleaseBatch();
        }

        MilestoneDao.LockedMilestone updated = milestoneDao.findMilestoneById(id);
        return ResponseEntity.ok(EscrowService.MilestoneDto.from(updated));
    }
}
