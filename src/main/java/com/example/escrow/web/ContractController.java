package com.example.escrow.web;

import com.example.escrow.domain.Contract;
import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.Milestone;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.domain.UserRole;
import com.example.escrow.ledger.DeliverableDao;
import com.example.escrow.ledger.DisputeDao;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.service.ContractService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.Future;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/contracts")
public class ContractController {

    private final ContractService contractService;
    private final DeliverableDao deliverableDao;
    private final DisputeDao disputeDao;

    public ContractController(ContractService contractService,
                              DeliverableDao deliverableDao,
                              DisputeDao disputeDao) {
        this.contractService = contractService;
        this.deliverableDao = deliverableDao;
        this.disputeDao = disputeDao;
    }

    public record CreateContractRequest(
            @NotBlank(message = "Freelancer email is required")
            @Email(message = "Valid freelancer email is required")
            String freelancerEmail,
            @NotBlank(message = "Title is required")
            @Size(max = 160, message = "Title must be at most 160 characters")
            String title,
            @Positive(message = "Review window hours must be positive")
            @Max(value = Contract.MAX_REVIEW_WINDOW_HOURS, message = Contract.MAX_REVIEW_WINDOW_MESSAGE)
            Integer reviewWindowHours) {
    }

    public record AddMilestoneRequest(
            @NotBlank(message = "Title is required")
            @Size(max = 160, message = "Title must be at most 160 characters")
            String title,
            String description,
            @NotNull(message = "Amount in paise is required")
            @Positive(message = "Amount in paise must be positive")
            @Max(value = Milestone.MAX_AMOUNT_PAISE, message = Milestone.MAX_AMOUNT_MESSAGE)
            Long amountPaise,
            @NotNull(message = "Due date is required")
            @Future(message = "Due date must be in the future")
            Instant dueAt) {
    }

    public record ContractSummary(
            Long id,
            Long clientId,
            String clientName,
            Long freelancerId,
            String freelancerName,
            String title,
            ContractStatus status,
            int reviewWindowHours,
            Instant createdAt) {
        static ContractSummary from(Contract c) {
            return new ContractSummary(
                    c.getId(),
                    c.getClient().getId(),
                    c.getClient().getFullName(),
                    c.getFreelancer().getId(),
                    c.getFreelancer().getFullName(),
                    c.getTitle(),
                    c.getStatus(),
                    c.getReviewWindowHours(),
                    c.getCreatedAt());
        }
    }

    public record MilestoneResponse(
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
            Instant createdAt,
            Long latestDeliverableId,
            String latestDeliverableName,
            Integer latestDeliverableSizeBytes,
            String latestDeliverableContentType,
            String latestDeliverableSha256,
            Instant latestDeliverableUploadedAt,
            String deliverableUrl,
            String submissionNotes,
            String latestDisputeStatus) {
        static MilestoneResponse from(Milestone m) {
            return from(m, null, null);
        }

        static MilestoneResponse from(Milestone m,
                                      DeliverableDao.DeliverableSummary deliverable,
                                      String latestDisputeStatus) {
            return new MilestoneResponse(
                    m.getId(),
                    m.getContract().getId(),
                    m.getSeq(),
                    m.getTitle(),
                    m.getDescription(),
                    m.getStatus(),
                    m.getAmountPaise(),
                    m.getDueAt(),
                    m.getReviewDeadline(),
                    m.getRevisionCount(),
                    m.getCreatedAt(),
                    deliverable != null ? deliverable.id() : null,
                    deliverable != null ? deliverable.fileName() : null,
                    deliverable != null ? deliverable.sizeBytes() : null,
                    deliverable != null ? deliverable.contentType() : null,
                    deliverable != null && deliverable.sha256() != null
                            ? HexFormat.of().formatHex(deliverable.sha256()) : null,
                    deliverable != null ? deliverable.uploadedAt() : null,
                    deliverable != null ? deliverable.deliverableUrl() : null,
                    deliverable != null ? deliverable.submissionNotes() : null,
                    latestDisputeStatus);
        }
    }

    public record ContractDetailResponse(
            Long id,
            Long clientId,
            String clientName,
            Long freelancerId,
            String freelancerName,
            String title,
            ContractStatus status,
            int reviewWindowHours,
            Instant createdAt,
            List<MilestoneResponse> milestones) {
        static ContractDetailResponse from(Contract c,
                                           List<Milestone> milestones,
                                           Map<Long, DeliverableDao.DeliverableSummary> deliverablesByMilestone,
                                           Map<Long, String> disputeStatusByMilestone) {
            return new ContractDetailResponse(
                    c.getId(),
                    c.getClient().getId(),
                    c.getClient().getFullName(),
                    c.getFreelancer().getId(),
                    c.getFreelancer().getFullName(),
                    c.getTitle(),
                    c.getStatus(),
                    c.getReviewWindowHours(),
                    c.getCreatedAt(),
                    milestones.stream()
                            .map(m -> MilestoneResponse.from(m,
                                    deliverablesByMilestone.get(m.getId()),
                                    disputeStatusByMilestone.get(m.getId())))
                            .toList());
        }
    }

    private record Actor(Long userId, UserRole role) {
    }

    @PostMapping
    public ResponseEntity<ContractSummary> createContract(@Valid @RequestBody CreateContractRequest req,
                                                          HttpServletRequest request) {
        Actor actor = currentActor(request);
        Contract created = contractService.createContract(
                actor.userId(), actor.role(), req.freelancerEmail(), req.title(), req.reviewWindowHours());
        return ResponseEntity.status(HttpStatus.CREATED).body(ContractSummary.from(created));
    }

    @PostMapping("/{id}/accept")
    public ResponseEntity<ContractSummary> acceptContract(@PathVariable Long id,
                                                          HttpServletRequest request) {
        Actor actor = currentActor(request);
        Contract accepted = contractService.acceptContract(id, actor.userId(), actor.role());
        return ResponseEntity.ok(ContractSummary.from(accepted));
    }

    @PostMapping("/{id}/milestones")
    public ResponseEntity<MilestoneResponse> addMilestone(@PathVariable Long id,
                                                          @Valid @RequestBody AddMilestoneRequest req,
                                                          HttpServletRequest request) {
        Actor actor = currentActor(request);
        Milestone created = contractService.addMilestone(
                id, actor.userId(), req.title(), req.description(), req.amountPaise(), req.dueAt());
        return ResponseEntity.status(HttpStatus.CREATED).body(MilestoneResponse.from(created));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ContractDetailResponse> getContract(@PathVariable Long id,
                                                              HttpServletRequest request) {
        Actor actor = currentActor(request);
        ContractService.ContractWithMilestones result = contractService.getContract(
                id, actor.userId(), actor.role());
        List<Long> milestoneIds = result.milestones().stream().map(Milestone::getId).toList();
        Map<Long, DeliverableDao.DeliverableSummary> deliverables = deliverableDao.findLatestByMilestoneIds(milestoneIds);
        Map<Long, String> disputes = disputeDao.findLatestStatusByMilestoneIds(milestoneIds);
        return ResponseEntity.ok(ContractDetailResponse.from(
                result.contract(), result.milestones(), deliverables, disputes));
    }

    @GetMapping
    public ResponseEntity<List<ContractSummary>> listContracts(HttpServletRequest request) {
        Actor actor = currentActor(request);
        List<ContractSummary> list = contractService.listContracts(actor.userId(), actor.role())
                .stream()
                .map(ContractSummary::from)
                .toList();
        return ResponseEntity.ok(list);
    }

    private Actor currentActor(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        Long userId = (Long) session.getAttribute(SessionConstants.USER_ID);
        UserRole role = UserRole.valueOf((String) session.getAttribute(SessionConstants.USER_ROLE));
        return new Actor(userId, role);
    }
}
