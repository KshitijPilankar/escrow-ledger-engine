package com.example.escrow.service;

import com.example.escrow.aop.AuditContext;
import com.example.escrow.aop.Audited;
import com.example.escrow.domain.Contract;
import com.example.escrow.domain.ContractRepository;
import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.Milestone;
import com.example.escrow.domain.MilestoneRepository;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.domain.TransitionPolicy;
import com.example.escrow.domain.User;
import com.example.escrow.domain.UserRepository;
import com.example.escrow.domain.UserRole;
import com.example.escrow.web.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;

@Service
public class ContractService {

    private static final int DEFAULT_REVIEW_WINDOW_HOURS = 72;

    private final ContractRepository contractRepository;
    private final MilestoneRepository milestoneRepository;
    private final UserRepository userRepository;
    private final JdbcTemplate jdbcTemplate;

    public ContractService(ContractRepository contractRepository,
                           MilestoneRepository milestoneRepository,
                           UserRepository userRepository,
                           JdbcTemplate jdbcTemplate) {
        this.contractRepository = contractRepository;
        this.milestoneRepository = milestoneRepository;
        this.userRepository = userRepository;
        this.jdbcTemplate = jdbcTemplate;
    }

    public record ContractWithMilestones(Contract contract, List<Milestone> milestones) {
    }

    @Transactional
    @Audited(action = "CREATE_CONTRACT", entityType = "CONTRACT")
    public Contract createContract(Long actorId,
                                   UserRole actorRole,
                                   String freelancerEmail,
                                   String title,
                                   Integer reviewWindowHours) {
        if (actorRole != UserRole.CLIENT) {
            throw ApiException.forbidden("FORBIDDEN", "Only clients can create contracts");
        }

        User client = userRepository.findById(actorId)
                .orElseThrow(() -> ApiException.unauthorized("UNAUTHORIZED", "User not found"));

        String normalizedEmail = freelancerEmail.trim().toLowerCase(Locale.ROOT);
        // One answer for "no account" and "not a freelancer", so this cannot be used to list who has an account
        User freelancer = userRepository.findByEmail(normalizedEmail)
                .filter(u -> u.getRole() == UserRole.FREELANCER || u.getId().equals(client.getId()))
                .orElseThrow(() -> ApiException.unprocessable("FREELANCER_NOT_FOUND", "Freelancer account not found"));

        if (freelancer.getId().equals(client.getId())) {
            throw ApiException.unprocessable("SELF_CONTRACT", "Client and freelancer must be different users");
        }

        int windowHours = reviewWindowHours != null ? reviewWindowHours : DEFAULT_REVIEW_WINDOW_HOURS;
        if (windowHours <= 0) {
            throw ApiException.unprocessable("VALIDATION_ERROR", "Review window hours must be positive");
        }
        if (windowHours > Contract.MAX_REVIEW_WINDOW_HOURS) {
            throw ApiException.unprocessable("VALIDATION_ERROR", Contract.MAX_REVIEW_WINDOW_MESSAGE);
        }

        Contract contract = contractRepository.save(
                new Contract(client, freelancer, title.trim(), windowHours));
        AuditContext.record(actorId, contract.getId(), null, contract.getStatus().name());
        return contract;
    }

    @Transactional
    @Audited(action = "ACCEPT_CONTRACT", entityType = "CONTRACT")
    public Contract acceptContract(Long contractId, Long actorId, UserRole actorRole) {
        Contract contract = findContractOrThrow(contractId);
        if (actorRole != UserRole.FREELANCER || !contract.getFreelancer().getId().equals(actorId)) {
            throw ApiException.forbidden("FORBIDDEN", "Only the assigned freelancer can accept this contract");
        }
        TransitionPolicy.requireTransition(contract.getStatus(), ContractStatus.ACTIVE);
        ContractStatus previous = contract.getStatus();
        contract.setStatus(ContractStatus.ACTIVE);
        AuditContext.record(actorId, contract.getId(), previous.name(), ContractStatus.ACTIVE.name());
        return contractRepository.save(contract);
    }

    @Transactional
    @Audited(action = "ADD_MILESTONE", entityType = "MILESTONE")
    public Milestone addMilestone(Long contractId,
                                  Long actorId,
                                  String title,
                                  String description,
                                  Long amountPaise,
                                  Instant dueAt) {
        Contract contract = findContractOrThrow(contractId);
        if (!contract.getClient().getId().equals(actorId)) {
            throw ApiException.forbidden("FORBIDDEN", "Only the contract client can add milestones");
        }
        if (contract.getStatus() != ContractStatus.DRAFT && contract.getStatus() != ContractStatus.ACTIVE) {
            throw ApiException.conflict(
                    "INVALID_TRANSITION",
                    "Cannot add milestones to a " + contract.getStatus() + " contract");
        }
        if (amountPaise == null || amountPaise <= 0) {
            throw ApiException.unprocessable("INVALID_AMOUNT", "Milestone amount must be greater than zero");
        }
        if (amountPaise > Milestone.MAX_AMOUNT_PAISE) {
            throw ApiException.unprocessable("INVALID_AMOUNT", Milestone.MAX_AMOUNT_MESSAGE);
        }

        int nextSeq = milestoneRepository.findMaxSeqByContractId(contractId) + 1;
        String cleanDescription = description != null ? description.trim() : null;
        Milestone milestone = milestoneRepository.save(
                new Milestone(contract, nextSeq, title.trim(), cleanDescription, amountPaise, dueAt));

        jdbcTemplate.update(
                "INSERT INTO accounts (type, milestone_id, balance_paise) VALUES ('ESCROW', ?, 0)",
                milestone.getId());
        AuditContext.record(actorId, milestone.getId(), null, MilestoneStatus.PENDING_FUNDING.name());

        return milestone;
    }

    @Transactional(readOnly = true)
    public ContractWithMilestones getContract(Long contractId, Long actorId, UserRole actorRole) {
        Contract contract = findContractOrThrow(contractId);
        boolean isParty = contract.getClient().getId().equals(actorId)
                || contract.getFreelancer().getId().equals(actorId);
        boolean isPrivileged = actorRole == UserRole.ADMIN || actorRole == UserRole.ARBITRATOR;
        if (!isParty && !isPrivileged) {
            throw ApiException.forbidden("FORBIDDEN", "You do not have access to this contract");
        }
        List<Milestone> milestones = milestoneRepository.findByContractIdOrderBySeqAsc(contractId);
        return new ContractWithMilestones(contract, milestones);
    }

    @Transactional(readOnly = true)
    public List<Contract> listContracts(Long actorId, UserRole actorRole) {
        if (actorRole == UserRole.ADMIN || actorRole == UserRole.ARBITRATOR) {
            return contractRepository.findAllWithPartiesOrderByCreatedAtDesc();
        }
        return contractRepository.findAllByPartyIdOrderByCreatedAtDesc(actorId);
    }

    private Contract findContractOrThrow(Long contractId) {
        return contractRepository.findWithPartiesById(contractId)
                .orElseThrow(() -> ApiException.notFound("CONTRACT_NOT_FOUND", "Contract not found"));
    }
}
