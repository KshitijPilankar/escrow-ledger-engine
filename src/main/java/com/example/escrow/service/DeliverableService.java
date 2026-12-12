package com.example.escrow.service;

import com.example.escrow.aop.AuditContext;
import com.example.escrow.aop.Audited;
import com.example.escrow.aop.RetryOnDeadlock;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.domain.TransitionPolicy;
import com.example.escrow.domain.UserRole;
import com.example.escrow.idempotency.IdempotencyStore;
import com.example.escrow.ledger.DeliverableDao;
import com.example.escrow.ledger.MilestoneDao;
import com.example.escrow.web.ApiException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;

@Service
public class DeliverableService {

    public static final int MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024;

    public record DeliverableDto(
            long id,
            long milestoneId,
            long uploadedBy,
            String fileName,
            String contentType,
            int sizeBytes,
            String sha256,
            Instant uploadedAt,
            MilestoneStatus milestoneStatus,
            Instant reviewDeadline
    ) {
    }

    private final IdempotencyStore idempotencyStore;
    private final MilestoneDao milestoneDao;
    private final DeliverableDao deliverableDao;
    private final ObjectMapper objectMapper;

    public DeliverableService(IdempotencyStore idempotencyStore,
                              MilestoneDao milestoneDao,
                              DeliverableDao deliverableDao,
                              ObjectMapper objectMapper) {
        this.idempotencyStore = idempotencyStore;
        this.milestoneDao = milestoneDao;
        this.deliverableDao = deliverableDao;
        this.objectMapper = objectMapper;
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "SUBMIT", entityType = "MILESTONE")
    public IdempotencyStore.IdempotentResponse uploadDeliverable(long userId,
                                                                 long milestoneId,
                                                                 String idemKey,
                                                                 byte[] requestHash,
                                                                 String originalFileName,
                                                                 String contentType,
                                                                 byte[] bytes) {
        // 1. Insert idempotency key before locking business rows
        idempotencyStore.insertKey(userId, idemKey, requestHash);

        // 2. Lock in strict order: contract -> milestone
        long contractId = milestoneDao.findContractIdForMilestone(milestoneId);
        MilestoneDao.LockedContract contract = milestoneDao.lockContract(contractId);
        MilestoneDao.LockedMilestone milestone = milestoneDao.lockMilestone(milestoneId);

        // 3. Re-check ownership and milestone status after locking
        if (contract.freelancerId() != userId) {
            throw ApiException.forbidden("FORBIDDEN", "Only the contract freelancer can upload deliverables");
        }
        TransitionPolicy.requireTransition(milestone.status(), MilestoneStatus.SUBMITTED);

        validateFileBytes(bytes);

        String safeFileName = sanitizeFileName(originalFileName);
        String safeContentType = normalizeContentType(contentType);
        byte[] sha256Bytes = computeSha256(bytes);

        // 4. Persist BLOB deliverable and transition milestone FUNDED -> SUBMITTED
        DeliverableDao.DeliverableSummary saved = deliverableDao.insert(
                milestoneId,
                userId,
                safeFileName,
                safeContentType,
                bytes.length,
                sha256Bytes,
                bytes);

        milestoneDao.markSubmitted(milestoneId, contract.reviewWindowHours());
        MilestoneDao.LockedMilestone updated = milestoneDao.findMilestoneById(milestoneId);
        AuditContext.record(userId, milestoneId, milestone.status().name(), MilestoneStatus.SUBMITTED.name());

        DeliverableDto dto = new DeliverableDto(
                saved.id(),
                saved.milestoneId(),
                saved.uploadedBy(),
                saved.fileName(),
                saved.contentType(),
                saved.sizeBytes(),
                HexFormat.of().formatHex(saved.sha256()),
                saved.uploadedAt(),
                updated.status(),
                updated.reviewDeadline());

        String bodyJson = toJson(dto);
        idempotencyStore.storeResponse(userId, idemKey, 201, bodyJson);
        return new IdempotencyStore.IdempotentResponse(201, bodyJson);
    }

    @Transactional(readOnly = true)
    public DeliverableDao.DeliverableDownload downloadDeliverable(long userId, UserRole role, long deliverableId) {
        DeliverableDao.DeliverableDownload download = deliverableDao.findForDownload(deliverableId);
        boolean allowed = role == UserRole.ADMIN
                || role == UserRole.ARBITRATOR
                || download.clientId() == userId
                || download.freelancerId() == userId;
        if (!allowed) {
            throw ApiException.forbidden("FORBIDDEN", "You do not have access to this deliverable");
        }
        return download;
    }

    public static void validateFileBytes(byte[] bytes) {
        if (bytes == null || bytes.length < 1) {
            throw ApiException.unprocessable("INVALID_FILE", "Deliverable file must be at least 1 byte");
        }
        if (bytes.length > MAX_FILE_SIZE_BYTES) {
            throw ApiException.unprocessable("FILE_TOO_LARGE", "Uploaded file exceeds the 10 MB limit");
        }
    }

    public static byte[] computeSha256(byte[] bytes) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(bytes);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    public static String sanitizeFileName(String rawName) {
        if (rawName == null || rawName.isBlank()) {
            return "deliverable";
        }
        String base = rawName.replace('\\', '/');
        int lastSlash = base.lastIndexOf('/');
        if (lastSlash >= 0) {
            base = base.substring(lastSlash + 1);
        }
        String cleaned = base.replaceAll("[\\r\\n\"\\\\]", "_").trim();
        if (cleaned.isEmpty()) {
            return "deliverable";
        }
        return cleaned.length() > 255 ? cleaned.substring(0, 255) : cleaned;
    }

    public static String normalizeContentType(String rawContentType) {
        if (rawContentType == null || rawContentType.isBlank()) {
            return "application/octet-stream";
        }
        String trimmed = rawContentType.trim();
        return trimmed.length() > 100 ? trimmed.substring(0, 100) : trimmed;
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize response JSON", e);
        }
    }
}
