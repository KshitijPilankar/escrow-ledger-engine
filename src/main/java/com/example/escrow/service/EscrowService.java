package com.example.escrow.service;

import com.example.escrow.aop.AuditContext;
import com.example.escrow.aop.Audited;
import com.example.escrow.aop.RetryOnDeadlock;
import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.Milestone;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.domain.TransitionPolicy;
import com.example.escrow.idempotency.IdempotencyStore;
import com.example.escrow.ledger.AccountDao;
import com.example.escrow.ledger.AccountRow;
import com.example.escrow.ledger.LedgerPoster;
import com.example.escrow.ledger.LedgerTransactionType;
import com.example.escrow.ledger.MilestoneDao;
import com.example.escrow.payment.PaymentOrderDao;
import com.example.escrow.ledger.WalletEntryRow;
import com.example.escrow.web.ApiException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
public class EscrowService {

    public record MilestoneDto(
            Long id,
            Long contractId,
            int seq,
            String title,
            String description,
            MilestoneStatus status,
            Long amountPaise,
            Instant dueAt,
            Instant reviewDeadline,
            int revisionCount,
            Instant createdAt
    ) {
        public static MilestoneDto from(MilestoneDao.LockedMilestone m) {
            return new MilestoneDto(
                    m.id(),
                    m.contractId(),
                    m.seq(),
                    m.title(),
                    m.description(),
                    m.status(),
                    m.amountPaise(),
                    m.dueAt(),
                    m.reviewDeadline(),
                    m.revisionCount(),
                    m.createdAt());
        }
    }

    public record WalletSummary(long accountId, long userId, long balancePaise) {
    }

    private final IdempotencyStore idempotencyStore;
    private final MilestoneDao milestoneDao;
    private final AccountDao accountDao;
    private final LedgerPoster ledgerPoster;
    private final PaymentOrderDao paymentOrderDao;
    private final ObjectMapper objectMapper;

    public EscrowService(IdempotencyStore idempotencyStore,
                         MilestoneDao milestoneDao,
                         AccountDao accountDao,
                         LedgerPoster ledgerPoster,
                         PaymentOrderDao paymentOrderDao,
                         ObjectMapper objectMapper) {
        this.idempotencyStore = idempotencyStore;
        this.milestoneDao = milestoneDao;
        this.accountDao = accountDao;
        this.ledgerPoster = ledgerPoster;
        this.paymentOrderDao = paymentOrderDao;
        this.objectMapper = objectMapper;
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "FUND", entityType = "MILESTONE")
    public IdempotencyStore.IdempotentResponse fundMilestone(long userId,
                                                             long milestoneId,
                                                             String idemKey,
                                                             byte[] requestHash) {
        // 1. Insert idempotency key before locking business rows
        idempotencyStore.insertKey(userId, idemKey, requestHash);

        // 2. Lock in strict order: contract -> milestone -> accounts by ascending id
        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedContract contract = milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);

        AccountRow external = accountDao.findExternalAccount();
        AccountRow escrow = accountDao.findEscrowByMilestoneId(milestoneId);
        accountDao.lockByIdsAscending(external.id(), escrow.id());

        // 3. Re-check ownership, contract status, and milestone status after locking
        if (contract.clientId() != userId) {
            throw ApiException.forbidden("FORBIDDEN", "Only the contract client can fund this milestone");
        }
        if (contract.status() != ContractStatus.ACTIVE) {
            throw ApiException.conflict(
                    "INVALID_TRANSITION",
                    "Contract must be ACTIVE before funding milestones (current: " + contract.status() + ")");
        }
        TransitionPolicy.requireTransition(milestone.status(), MilestoneStatus.FUNDED);
        // Rows saved before the limit existed
        if (milestone.amountPaise() > Milestone.MAX_AMOUNT_PAISE) {
            throw ApiException.unprocessable("INVALID_AMOUNT", Milestone.MAX_AMOUNT_MESSAGE);
        }

        // 4. Post double-entry FUND transaction and update milestone status via JDBC
        postFunding(userId, milestone, external.id(), escrow.id());

        MilestoneDao.LockedMilestone updated = milestoneDao.findMilestoneById(milestoneId);
        String bodyJson = toJson(MilestoneDto.from(updated));
        idempotencyStore.storeResponse(userId, idemKey, 200, bodyJson);
        return new IdempotencyStore.IdempotentResponse(200, bodyJson);
    }

    /**
     * Locks a captured Razorpay payment into escrow. Checkout's callback and the webhook both land
     * here; the payment order lock makes the second one a no-op. Money that can no longer be used
     * (milestone cancelled or already funded) is marked for refund instead of touching the ledger.
     *
     * @return the order's status afterwards: PAID, REFUND_PENDING or REFUNDED
     */
    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "FUND", entityType = "MILESTONE")
    public String fundFromGateway(long paymentOrderId, String paymentId) {
        PaymentOrderDao.PaymentOrder order = paymentOrderDao.lock(paymentOrderId);
        if (!"CREATED".equals(order.status())) {
            return order.status();
        }

        long milestoneId = order.milestoneId();
        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedContract contract = milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);
        AccountRow external = accountDao.findExternalAccount();
        AccountRow escrow = accountDao.findEscrowByMilestoneId(milestoneId);
        accountDao.lockByIdsAscending(external.id(), escrow.id());

        if (contract.status() != ContractStatus.ACTIVE
                || milestone.status() != MilestoneStatus.PENDING_FUNDING
                || milestone.amountPaise() != order.amountPaise()) {
            paymentOrderDao.markRefundPending(order.id(), paymentId,
                    "Milestone was " + milestone.status() + " when the payment arrived");
            return "REFUND_PENDING";
        }

        long transactionId = postFunding(order.clientId(), milestone, external.id(), escrow.id());
        paymentOrderDao.markPaid(order.id(), paymentId, transactionId);
        return "PAID";
    }

    /** Dr payment gateway, Cr milestone escrow. The caller holds the locks. */
    private long postFunding(long actorId, MilestoneDao.LockedMilestone milestone, long externalId, long escrowId) {
        long transactionId = ledgerPoster.post(
                LedgerTransactionType.FUND,
                milestone.id(),
                actorId,
                externalId,
                escrowId,
                milestone.amountPaise());
        milestoneDao.updateMilestoneStatus(milestone.id(), MilestoneStatus.FUNDED);
        AuditContext.record(actorId, milestone.id(), milestone.status().name(), MilestoneStatus.FUNDED.name());
        return transactionId;
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "CANCEL", entityType = "MILESTONE")
    public IdempotencyStore.IdempotentResponse cancelMilestone(long userId,
                                                               long milestoneId,
                                                               String idemKey,
                                                               byte[] requestHash) {
        // 1. Insert idempotency key before locking business rows
        idempotencyStore.insertKey(userId, idemKey, requestHash);

        // 2. Lock contract -> milestone
        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedContract contract = milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);

        // 3. Re-check ownership and transition rules after locking
        if (contract.clientId() != userId) {
            throw ApiException.forbidden("FORBIDDEN", "Only the contract client can cancel this milestone");
        }
        TransitionPolicy.requireTransition(milestone.status(), MilestoneStatus.CANCELLED);

        // 4. Update milestone status
        milestoneDao.updateMilestoneStatus(milestoneId, MilestoneStatus.CANCELLED);
        AuditContext.record(userId, milestoneId, milestone.status().name(), MilestoneStatus.CANCELLED.name());

        // 5. Transition contract to COMPLETED (or CANCELLED if none funded) when all milestones are terminal
        completeContractIfAllTerminal(contractId, contract.status());

        MilestoneDao.LockedMilestone updated = milestoneDao.findMilestoneById(milestoneId);
        String bodyJson = toJson(MilestoneDto.from(updated));
        idempotencyStore.storeResponse(userId, idemKey, 200, bodyJson);
        return new IdempotencyStore.IdempotentResponse(200, bodyJson);
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "APPROVE", entityType = "MILESTONE")
    public IdempotencyStore.IdempotentResponse approveMilestone(long userId,
                                                                 long milestoneId,
                                                                 String idemKey,
                                                                 byte[] requestHash) {
        // 1. Insert idempotency key before locking business rows
        idempotencyStore.insertKey(userId, idemKey, requestHash);

        // 2. Lock in strict order: contract -> milestone -> accounts by ascending id
        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedContract contract = milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);

        AccountRow escrow = accountDao.findEscrowByMilestoneId(milestoneId);
        AccountRow freelancerWallet = accountDao.findWalletByUserId(contract.freelancerId());
        accountDao.lockByIdsAscending(escrow.id(), freelancerWallet.id());

        // 3. Re-check ownership, status, and DB UTC review_deadline after locking
        if (contract.clientId() != userId) {
            throw ApiException.forbidden("FORBIDDEN", "Only the contract client can approve this milestone");
        }
        // The matrix also allows DISPUTED -> RELEASED (arbitrator only); a client approval must start from SUBMITTED.
        requireClientSettlementSource(milestone.status(), MilestoneStatus.SUBMITTED, MilestoneStatus.RELEASED);

        Instant dbNow = milestoneDao.currentUtcTimestamp();
        if (milestone.reviewDeadline() == null || dbNow.isAfter(milestone.reviewDeadline())) {
            throw ApiException.conflict(
                    "REVIEW_WINDOW_EXPIRED",
                    "Review window has expired; milestone is awaiting auto-release");
        }

        // 4. Post double-entry RELEASE transaction and update milestone status
        ledgerPoster.post(
                LedgerTransactionType.RELEASE,
                milestoneId,
                userId,
                escrow.id(),
                freelancerWallet.id(),
                milestone.amountPaise());
        milestoneDao.updateMilestoneStatus(milestoneId, MilestoneStatus.RELEASED);
        AuditContext.record(userId, milestoneId, milestone.status().name(), MilestoneStatus.RELEASED.name());

        // 5. Transition contract to COMPLETED if all milestones are terminal
        completeContractIfAllTerminal(contractId, contract.status());

        MilestoneDao.LockedMilestone updated = milestoneDao.findMilestoneById(milestoneId);
        String bodyJson = toJson(MilestoneDto.from(updated));
        idempotencyStore.storeResponse(userId, idemKey, 200, bodyJson);
        return new IdempotencyStore.IdempotentResponse(200, bodyJson);
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "REQUEST_CHANGES", entityType = "MILESTONE")
    public IdempotencyStore.IdempotentResponse requestChanges(long userId,
                                                               long milestoneId,
                                                               String idemKey,
                                                               byte[] requestHash) {
        // 1. Insert idempotency key before locking business rows
        idempotencyStore.insertKey(userId, idemKey, requestHash);

        // 2. Lock contract -> milestone
        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedContract contract = milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);

        // 3. Re-check ownership, status, revision limit, and DB UTC review_deadline
        if (contract.clientId() != userId) {
            throw ApiException.forbidden("FORBIDDEN", "Only the contract client can request changes");
        }
        TransitionPolicy.requireTransition(milestone.status(), MilestoneStatus.FUNDED);

        if (milestone.revisionCount() >= 2) {
            throw ApiException.conflict(
                    "MAX_REVISIONS_REACHED",
                    "Maximum of 2 change requests reached for this milestone");
        }
        Instant dbNow = milestoneDao.currentUtcTimestamp();
        if (milestone.reviewDeadline() == null || dbNow.isAfter(milestone.reviewDeadline())) {
            throw ApiException.conflict(
                    "REVIEW_WINDOW_EXPIRED",
                    "Review window has expired; cannot request changes");
        }

        // 4. Increment revision_count, clear review_deadline, extend due_at by 72h, transition SUBMITTED -> FUNDED
        milestoneDao.requestChanges(milestoneId);
        AuditContext.record(userId, milestoneId, milestone.status().name(), MilestoneStatus.FUNDED.name());

        MilestoneDao.LockedMilestone updated = milestoneDao.findMilestoneById(milestoneId);
        String bodyJson = toJson(MilestoneDto.from(updated));
        idempotencyStore.storeResponse(userId, idemKey, 200, bodyJson);
        return new IdempotencyStore.IdempotentResponse(200, bodyJson);
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "RECLAIM", entityType = "MILESTONE")
    public IdempotencyStore.IdempotentResponse reclaimOverdueMilestone(long userId,
                                                                       long milestoneId,
                                                                       String idemKey,
                                                                       byte[] requestHash) {
        // 1. Insert idempotency key before locking business rows
        idempotencyStore.insertKey(userId, idemKey, requestHash);

        // 2. Lock in strict order: contract -> milestone -> accounts by ascending id
        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedContract contract = milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);

        AccountRow escrow = accountDao.findEscrowByMilestoneId(milestoneId);
        AccountRow clientWallet = accountDao.findWalletByUserId(contract.clientId());
        accountDao.lockByIdsAscending(escrow.id(), clientWallet.id());

        // 3. Re-check ownership, status, and 48h grace period after locking
        if (contract.clientId() != userId) {
            throw ApiException.forbidden("FORBIDDEN", "Only the contract client can reclaim this milestone");
        }
        // The matrix also allows DISPUTED -> REFUNDED (arbitrator only); a client reclaim must start from FUNDED.
        requireClientSettlementSource(milestone.status(), MilestoneStatus.FUNDED, MilestoneStatus.REFUNDED);

        Instant dbNow = milestoneDao.currentUtcTimestamp();
        Instant graceDeadline = milestone.dueAt().plus(48, ChronoUnit.HOURS);
        if (!dbNow.isAfter(graceDeadline)) {
            throw ApiException.conflict(
                    "GRACE_PERIOD_ACTIVE",
                    "Milestone can only be reclaimed after the 48-hour grace period following dueAt");
        }

        // 4. Post double-entry REFUND transaction and update milestone status
        ledgerPoster.post(
                LedgerTransactionType.REFUND,
                milestoneId,
                userId,
                escrow.id(),
                clientWallet.id(),
                milestone.amountPaise());
        milestoneDao.updateMilestoneStatus(milestoneId, MilestoneStatus.REFUNDED);
        AuditContext.record(userId, milestoneId, milestone.status().name(), MilestoneStatus.REFUNDED.name());

        // 5. Transition contract to COMPLETED if all milestones are terminal
        completeContractIfAllTerminal(contractId, contract.status());

        MilestoneDao.LockedMilestone updated = milestoneDao.findMilestoneById(milestoneId);
        String bodyJson = toJson(MilestoneDto.from(updated));
        idempotencyStore.storeResponse(userId, idemKey, 200, bodyJson);
        return new IdempotencyStore.IdempotentResponse(200, bodyJson);
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "AUTO_RELEASE", entityType = "MILESTONE")
    public boolean autoReleaseMilestone(long milestoneId) {
        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedContract contract = milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);

        if (milestone.status() != MilestoneStatus.SUBMITTED) {
            return false;
        }
        Instant dbNow = milestoneDao.currentUtcTimestamp();
        if (milestone.reviewDeadline() == null || !dbNow.isAfter(milestone.reviewDeadline())) {
            return false;
        }

        AccountRow escrow = accountDao.findEscrowByMilestoneId(milestoneId);
        AccountRow freelancerWallet = accountDao.findWalletByUserId(contract.freelancerId());
        accountDao.lockByIdsAscending(escrow.id(), freelancerWallet.id());

        ledgerPoster.post(
                LedgerTransactionType.RELEASE,
                milestoneId,
                null,
                escrow.id(),
                freelancerWallet.id(),
                milestone.amountPaise());
        milestoneDao.updateMilestoneStatus(milestoneId, MilestoneStatus.RELEASED);
        completeContractIfAllTerminal(contractId, contract.status());

        AuditContext.record(null, milestoneId, MilestoneStatus.SUBMITTED.name(), MilestoneStatus.RELEASED.name());
        return true;
    }

    /**
     * Client-initiated settlements are valid from exactly one source state. Checking only the
     * transition matrix would let a client settle a DISPUTED milestone and override the arbitrator.
     */
    private static void requireClientSettlementSource(MilestoneStatus actual,
                                                      MilestoneStatus required,
                                                      MilestoneStatus target) {
        if (actual != required) {
            throw ApiException.conflict(
                    "INVALID_TRANSITION",
                    "Milestone cannot transition from " + actual + " to " + target);
        }
        TransitionPolicy.requireTransition(actual, target);
    }

    public void completeContractIfAllTerminal(long contractId, ContractStatus currentStatus) {
        List<MilestoneStatus> statuses = milestoneDao.findMilestoneStatusesByContractId(contractId);
        boolean allTerminal = !statuses.isEmpty() && statuses.stream().allMatch(TransitionPolicy::isTerminal);
        if (!allTerminal) {
            return;
        }
        boolean anySettled = statuses.stream()
                .anyMatch(s -> s == MilestoneStatus.RELEASED || s == MilestoneStatus.REFUNDED);
        ContractStatus targetStatus = anySettled ? ContractStatus.COMPLETED : ContractStatus.CANCELLED;
        if (currentStatus != targetStatus) {
            TransitionPolicy.requireTransition(currentStatus, targetStatus);
            milestoneDao.updateContractStatus(contractId, targetStatus);
        }
    }

    @Transactional(readOnly = true)
    public WalletSummary getWallet(long userId) {
        AccountRow wallet = accountDao.findWalletByUserId(userId);
        return new WalletSummary(wallet.id(), wallet.userId(), wallet.balancePaise());
    }

    @Transactional(readOnly = true)
    public List<WalletEntryRow> getWalletEntries(long userId) {
        AccountRow wallet = accountDao.findWalletByUserId(userId);
        return accountDao.findWalletEntries(wallet.id());
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize response JSON", e);
        }
    }
}
