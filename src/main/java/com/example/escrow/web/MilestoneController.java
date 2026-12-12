package com.example.escrow.web;

import com.example.escrow.idempotency.IdempotencyStore;
import com.example.escrow.idempotency.IdempotentExecutor;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.service.EscrowService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/milestones")
public class MilestoneController {

    private final EscrowService escrowService;
    private final IdempotentExecutor idempotentExecutor;

    public MilestoneController(EscrowService escrowService, IdempotentExecutor idempotentExecutor) {
        this.escrowService = escrowService;
        this.idempotentExecutor = idempotentExecutor;
    }

    @PostMapping("/{id}/fund")
    public ResponseEntity<String> fundMilestone(@PathVariable long id,
                                                @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                                @RequestBody(required = false) String rawBody,
                                                HttpServletRequest request) {
        long userId = currentUserId(request);
        String validKey = IdempotencyStore.requireValidKey(idempotencyKey);
        byte[] requestHash = IdempotencyStore.sha256("FUND", id, rawBody);
        return idempotentExecutor.execute(
                userId,
                validKey,
                requestHash,
                () -> escrowService.fundMilestone(userId, id, validKey, requestHash));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<String> cancelMilestone(@PathVariable long id,
                                                  @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                                  @RequestBody(required = false) String rawBody,
                                                  HttpServletRequest request) {
        long userId = currentUserId(request);
        String validKey = IdempotencyStore.requireValidKey(idempotencyKey);
        byte[] requestHash = IdempotencyStore.sha256("CANCEL", id, rawBody);
        return idempotentExecutor.execute(
                userId,
                validKey,
                requestHash,
                () -> escrowService.cancelMilestone(userId, id, validKey, requestHash));
    }

    private long currentUserId(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        return (Long) session.getAttribute(SessionConstants.USER_ID);
    }
}
