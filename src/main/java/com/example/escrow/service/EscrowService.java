package com.example.escrow.service;

import com.example.escrow.aop.RetryOnDeadlock;
import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.domain.TransitionPolicy;
import com.example.escrow.idempotency.IdempotencyStore;
import com.example.escrow.ledger.AccountDao;
import com.example.escrow.ledger.AccountRow;
import com.example.escrow.ledger.LedgerPoster;
import com.example.escrow.ledger.LedgerTransactionType;
import com.example.escrow.ledger.MilestoneDao;
import com.example.escrow.ledger.WalletEntryRow;
import com.example.escrow.web.ApiException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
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
    private final ObjectMapper objectMapper;

    public EscrowService(IdempotencyStore idempotencyStore,
                         MilestoneDao milestoneDao,
                         AccountDao accountDao,
                         LedgerPoster ledgerPoster,
                         ObjectMapper objectMapper) {
        this.idempotencyStore = idempotencyStore;
        this.milestoneDao = milestoneDao;
        this.accountDao = accountDao;
        this.ledgerPoster = ledgerPoster;
        this.objectMapper = objectMapper;
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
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

        // 4. Post double-entry FUND transaction and update milestone status via JDBC
        ledgerPoster.post(
                LedgerTransactionType.FUND,
                milestoneId,
                userId,
                external.id(),
                escrow.id(),
                milestone.amountPaise());

        milestoneDao.updateMilestoneStatus(milestoneId, MilestoneStatus.FUNDED);

        MilestoneDao.LockedMilestone updated = milestoneDao.findMilestoneById(milestoneId);
        String bodyJson = toJson(MilestoneDto.from(updated));
        idempotencyStore.storeResponse(userId, idemKey, 200, bodyJson);
        return new IdempotencyStore.IdempotentResponse(200, bodyJson);
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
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

        // 5. Transition contract to COMPLETED (or CANCELLED if none funded) when all milestones are terminal
        List<MilestoneStatus> statuses = milestoneDao.findMilestoneStatusesByContractId(contractId);
        boolean allTerminal = !statuses.isEmpty() && statuses.stream().allMatch(TransitionPolicy::isTerminal);
        if (allTerminal) {
            boolean anySettled = statuses.stream()
                    .anyMatch(s -> s == MilestoneStatus.RELEASED || s == MilestoneStatus.REFUNDED);
            ContractStatus targetStatus = anySettled ? ContractStatus.COMPLETED : ContractStatus.CANCELLED;
            if (contract.status() != targetStatus) {
                TransitionPolicy.requireTransition(contract.status(), targetStatus);
                milestoneDao.updateContractStatus(contractId, targetStatus);
            }
        }

        MilestoneDao.LockedMilestone updated = milestoneDao.findMilestoneById(milestoneId);
        String bodyJson = toJson(MilestoneDto.from(updated));
        idempotencyStore.storeResponse(userId, idemKey, 200, bodyJson);
        return new IdempotencyStore.IdempotentResponse(200, bodyJson);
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
