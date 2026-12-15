package com.example.escrow.web;

import com.example.escrow.domain.UserRole;
import com.example.escrow.idempotency.IdempotencyStore;
import com.example.escrow.idempotency.IdempotentExecutor;
import com.example.escrow.ledger.DisputeDao;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.service.DisputeService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class DisputeController {

    private final DisputeService disputeService;
    private final DisputeDao disputeDao;
    private final IdempotentExecutor idempotentExecutor;
    private final ObjectMapper objectMapper;

    public DisputeController(DisputeService disputeService,
                             DisputeDao disputeDao,
                             IdempotentExecutor idempotentExecutor,
                             ObjectMapper objectMapper) {
        this.disputeService = disputeService;
        this.disputeDao = disputeDao;
        this.idempotentExecutor = idempotentExecutor;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/api/disputes")
    public ResponseEntity<List<DisputeDao.OpenDisputeView>> listOpenDisputes(HttpServletRequest request) {
        Actor actor = currentActor(request);
        if (actor.role() != UserRole.ARBITRATOR && actor.role() != UserRole.ADMIN) {
            throw ApiException.forbidden("FORBIDDEN", "Only arbitrators or admins can view the dispute queue");
        }
        return ResponseEntity.ok(disputeDao.findOpenDisputes());
    }

    @GetMapping("/api/milestones/{id}/disputes")
    public ResponseEntity<List<DisputeDao.MilestoneDisputeView>> listMilestoneDisputes(@PathVariable long id,
                                                                                       HttpServletRequest request) {
        Actor actor = currentActor(request);
        return ResponseEntity.ok(disputeService.listForMilestone(actor.userId(), actor.role(), id));
    }

    @PostMapping("/api/milestones/{id}/disputes")
    public ResponseEntity<String> openDispute(@PathVariable long id,
                                              @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                              @RequestBody(required = false) String rawBody,
                                              HttpServletRequest request) {
        Actor actor = currentActor(request);
        String validKey = IdempotencyStore.requireValidKey(idempotencyKey);
        JsonNode json = parseJson(rawBody);
        String reason = json.path("reason").asText("");
        byte[] requestHash = IdempotencyStore.sha256("OPEN_DISPUTE", id, rawBody);

        return idempotentExecutor.execute(
                actor.userId(),
                validKey,
                requestHash,
                () -> disputeService.openDispute(actor.userId(), id, validKey, requestHash, reason));
    }

    @PostMapping("/api/disputes/{id}/resolve")
    public ResponseEntity<String> resolveDispute(@PathVariable long id,
                                                 @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                                 @RequestBody(required = false) String rawBody,
                                                 HttpServletRequest request) {
        Actor actor = currentActor(request);
        String validKey = IdempotencyStore.requireValidKey(idempotencyKey);
        JsonNode json = parseJson(rawBody);
        String resolution = json.path("resolution").asText("");
        String notes = json.hasNonNull("notes") ? json.get("notes").asText() : null;
        byte[] requestHash = IdempotencyStore.sha256("RESOLVE_DISPUTE", id, rawBody);

        return idempotentExecutor.execute(
                actor.userId(),
                validKey,
                requestHash,
                () -> disputeService.resolveDispute(
                        actor.userId(), actor.role(), id, validKey, requestHash, resolution, notes));
    }

    private JsonNode parseJson(String rawBody) {
        if (rawBody == null || rawBody.isBlank()) {
            return objectMapper.createObjectNode();
        }
        try {
            return objectMapper.readTree(rawBody);
        } catch (Exception ex) {
            throw ApiException.unprocessable("INVALID_JSON", "Malformed JSON request body");
        }
    }

    private record Actor(long userId, UserRole role) {
    }

    private Actor currentActor(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        long userId = (Long) session.getAttribute(SessionConstants.USER_ID);
        UserRole role = UserRole.valueOf((String) session.getAttribute(SessionConstants.USER_ROLE));
        return new Actor(userId, role);
    }
}
