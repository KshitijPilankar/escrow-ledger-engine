package com.example.escrow.service;

import com.example.escrow.domain.Contract;
import com.example.escrow.domain.ContractRepository;
import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.Milestone;
import com.example.escrow.domain.MilestoneRepository;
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
        User freelancer = userRepository.findByEmail(normalizedEmail)
                .orElseThrow(() -> ApiException.unprocessable("FREELANCER_NOT_FOUND", "Freelancer account not found"));

        if (freelancer.getId().equals(client.getId())) {
            throw ApiException.unprocessable("SELF_CONTRACT", "Client and freelancer must be different users");
        }
        if (freelancer.getRole() != UserRole.FREELANCER) {
            throw ApiException.unprocessable("INVALID_FREELANCER", "Target user is not a freelancer");
        }

        int windowHours = reviewWindowHours != null ? reviewWindowHours : DEFAULT_REVIEW_WINDOW_HOURS;
        if (windowHours <= 0) {
            throw ApiException.unprocessable("VALIDATION_ERROR", "Review window hours must be positive");
        }

        Contract contract = new Contract(client, freelancer, title.trim(), windowHours);
        return contractRepository.save(contract);
    }

    @Transactional
    public Contract acceptContract(Long contractId, Long actorId, UserRole actorRole) {
        Contract contract = findContractOrThrow(contractId);
        if (actorRole != UserRole.FREELANCER || !contract.getFreelancer().getId().equals(actorId)) {
            throw ApiException.forbidden("FORBIDDEN", "Only the assigned freelancer can accept this contract");
        }
        TransitionPolicy.requireTransition(contract.getStatus(), ContractStatus.ACTIVE);
        contract.setStatus(ContractStatus.ACTIVE);
        return contractRepository.save(contract);
    }

    @Transactional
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

        int nextSeq = milestoneRepository.findMaxSeqByContractId(contractId) + 1;
        String cleanDescription = description != null ? description.trim() : null;
        Milestone milestone = milestoneRepository.save(
                new Milestone(contract, nextSeq, title.trim(), cleanDescription, amountPaise, dueAt));

        jdbcTemplate.update(
                "INSERT INTO accounts (type, milestone_id, balance_paise) VALUES ('ESCROW', ?, 0)",
                milestone.getId());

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
