package com.example.escrow.service;

import com.example.escrow.aop.AuditContext;
import com.example.escrow.aop.Audited;
import com.example.escrow.aop.RetryOnDeadlock;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.domain.TransitionPolicy;
import com.example.escrow.domain.UserRole;
import com.example.escrow.idempotency.IdempotencyStore;
import com.example.escrow.ledger.AccountDao;
import com.example.escrow.ledger.AccountRow;
import com.example.escrow.ledger.DisputeDao;
import com.example.escrow.ledger.LedgerPoster;
import com.example.escrow.ledger.LedgerTransactionType;
import com.example.escrow.ledger.MilestoneDao;
import com.example.escrow.web.ApiException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;

@Service
public class DisputeService {

    private final IdempotencyStore idempotencyStore;
    private final MilestoneDao milestoneDao;
    private final DisputeDao disputeDao;
    private final AccountDao accountDao;
    private final LedgerPoster ledgerPoster;
    private final EscrowService escrowService;
    private final ObjectMapper objectMapper;

    public DisputeService(IdempotencyStore idempotencyStore,
                          MilestoneDao milestoneDao,
                          DisputeDao disputeDao,
                          AccountDao accountDao,
                          LedgerPoster ledgerPoster,
                          EscrowService escrowService,
                          ObjectMapper objectMapper) {
        this.idempotencyStore = idempotencyStore;
        this.milestoneDao = milestoneDao;
        this.disputeDao = disputeDao;
        this.accountDao = accountDao;
        this.ledgerPoster = ledgerPoster;
        this.escrowService = escrowService;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public List<DisputeDao.MilestoneDisputeView> listForMilestone(long userId, UserRole role, long milestoneId) {
        DisputeDao.MilestoneParties parties = disputeDao.findMilestoneParties(milestoneId);
        boolean allowed = role == UserRole.ADMIN
                || role == UserRole.ARBITRATOR
                || parties.clientId() == userId
                || parties.freelancerId() == userId;
        if (!allowed) {
            throw ApiException.forbidden("FORBIDDEN", "You do not have access to this milestone's disputes");
        }
        return disputeDao.findByMilestoneId(milestoneId);
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "OPEN_DISPUTE", entityType = "MILESTONE")
    public IdempotencyStore.IdempotentResponse openDispute(long userId,
                                                            long milestoneId,
                                                            String idemKey,
                                                            byte[] requestHash,
                                                            String reason) {
        if (reason == null || reason.isBlank()) {
            throw ApiException.unprocessable("INVALID_INPUT", "Dispute reason is required");
        }

        // 1. Insert idempotency key before locking business rows
        idempotencyStore.insertKey(userId, idemKey, requestHash);

        // 2. Lock in strict order: contract -> milestone
        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedContract contract = milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);

        // 3. Re-check party membership, status, and review window
        if (contract.clientId() != userId && contract.freelancerId() != userId) {
            throw ApiException.forbidden("FORBIDDEN", "Only contract parties can open a dispute");
        }
        TransitionPolicy.requireTransition(milestone.status(), MilestoneStatus.DISPUTED);

        if (milestone.status() == MilestoneStatus.SUBMITTED) {
            Instant dbNow = milestoneDao.currentUtcTimestamp();
            if (milestone.reviewDeadline() == null || dbNow.isAfter(milestone.reviewDeadline())) {
                throw ApiException.conflict(
                        "REVIEW_WINDOW_EXPIRED",
                        "Cannot open dispute after the review window has expired");
            }
        }

        // 4. Insert OPEN dispute and transition milestone to DISPUTED
        long disputeId = disputeDao.insertOpenDispute(milestoneId, userId, reason.trim());
        milestoneDao.updateMilestoneStatus(milestoneId, MilestoneStatus.DISPUTED);
        AuditContext.record(userId, milestoneId, milestone.status().name(), MilestoneStatus.DISPUTED.name());

        DisputeDao.DisputeRow created = disputeDao.findById(disputeId);
        String bodyJson = toJson(created);
        idempotencyStore.storeResponse(userId, idemKey, 201, bodyJson);
        return new IdempotencyStore.IdempotentResponse(201, bodyJson);
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "RESOLVE_DISPUTE", entityType = "DISPUTE")
    public IdempotencyStore.IdempotentResponse resolveDispute(long userId,
                                                               UserRole role,
                                                               long disputeId,
                                                               String idemKey,
                                                               byte[] requestHash,
                                                               String resolution,
                                                               String notes) {
        if (!"RELEASE".equals(resolution) && !"REFUND".equals(resolution)) {
            throw ApiException.unprocessable("INVALID_INPUT", "Resolution must be RELEASE or REFUND");
        }

        // 1. Insert idempotency key before locking business rows
        idempotencyStore.insertKey(userId, idemKey, requestHash);

        if (role != UserRole.ARBITRATOR) {
            throw ApiException.forbidden("FORBIDDEN", "Only an ARBITRATOR can resolve disputes");
        }

        // 2. Lock in strict order: contract -> milestone -> dispute -> accounts by ascending id
        long milestoneId = disputeDao.findMilestoneIdForDispute(disputeId);
        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedContract contract = milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);
        DisputeDao.DisputeRow dispute = disputeDao.lockDispute(disputeId);

        if (!"OPEN".equals(dispute.status())) {
            throw ApiException.conflict("DISPUTE_ALREADY_RESOLVED", "Dispute is already resolved");
        }

        boolean isRelease = "RELEASE".equals(resolution);
        MilestoneStatus targetMilestoneStatus = isRelease ? MilestoneStatus.RELEASED : MilestoneStatus.REFUNDED;
        TransitionPolicy.requireTransition(milestone.status(), targetMilestoneStatus);

        AccountRow escrow = accountDao.findEscrowByMilestoneId(milestoneId);
        AccountRow targetWallet = isRelease
                ? accountDao.findWalletByUserId(contract.freelancerId())
                : accountDao.findWalletByUserId(contract.clientId());
        accountDao.lockByIdsAscending(escrow.id(), targetWallet.id());

        // 3. Post ledger transaction, update milestone & dispute, and complete contract if all terminal
        LedgerTransactionType txType = isRelease ? LedgerTransactionType.RELEASE : LedgerTransactionType.REFUND;
        ledgerPoster.post(txType, milestoneId, userId, escrow.id(), targetWallet.id(), milestone.amountPaise());
        milestoneDao.updateMilestoneStatus(milestoneId, targetMilestoneStatus);
        disputeDao.markResolved(disputeId, resolution, userId, notes);
        escrowService.completeContractIfAllTerminal(contractId, contract.status());

        AuditContext.record(userId, disputeId, "OPEN", "RESOLVED");

        DisputeDao.DisputeRow updated = disputeDao.findById(disputeId);
        String bodyJson = toJson(updated);
        idempotencyStore.storeResponse(userId, idemKey, 200, bodyJson);
        return new IdempotencyStore.IdempotentResponse(200, bodyJson);
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize response JSON", e);
        }
    }
}
