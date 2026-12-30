package com.example.escrow.web;

import com.example.escrow.idempotency.IdempotencyStore;
import com.example.escrow.idempotency.IdempotentExecutor;
import com.example.escrow.payment.RazorpayProperties;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.service.DeliverableService;
import com.example.escrow.service.EscrowService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.HexFormat;
import java.util.function.Supplier;

@RestController
@RequestMapping("/api/milestones")
public class MilestoneController {

    private final EscrowService escrowService;
    private final DeliverableService deliverableService;
    private final IdempotentExecutor idempotentExecutor;
    private final RazorpayProperties razorpay;

    public MilestoneController(EscrowService escrowService,
                               DeliverableService deliverableService,
                               IdempotentExecutor idempotentExecutor,
                               RazorpayProperties razorpay) {
        this.escrowService = escrowService;
        this.deliverableService = deliverableService;
        this.idempotentExecutor = idempotentExecutor;
        this.razorpay = razorpay;
    }

    @PostMapping("/{id}/fund")
    public ResponseEntity<String> fundMilestone(@PathVariable long id,
                                                @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                                @RequestBody(required = false) String rawBody,
                                                HttpServletRequest request) {
        // With Razorpay on, this simulated route would fund milestones for free.
        if (razorpay.enabled()) {
            throw ApiException.conflict("CHECKOUT_REQUIRED", "Pay through Razorpay Checkout to fund this milestone");
        }
        return executeIdempotent(id, idempotencyKey, "FUND", rawBody, request,
                (userId, validKey, requestHash) -> escrowService.fundMilestone(userId, id, validKey, requestHash));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<String> cancelMilestone(@PathVariable long id,
                                                  @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                                  @RequestBody(required = false) String rawBody,
                                                  HttpServletRequest request) {
        return executeIdempotent(id, idempotencyKey, "CANCEL", rawBody, request,
                (userId, validKey, requestHash) -> escrowService.cancelMilestone(userId, id, validKey, requestHash));
    }

    @PostMapping(value = "/{id}/deliverables", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<String> uploadDeliverable(@PathVariable long id,
                                                    @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                                    @RequestParam(value = "file", required = false) MultipartFile file,
                                                    @RequestParam(value = "deliverableUrl", required = false) String deliverableUrl,
                                                    @RequestParam(value = "submissionNotes", required = false) String submissionNotes,
                                                    HttpServletRequest request) throws IOException {
        long userId = currentUserId(request);
        String validKey = IdempotencyStore.requireValidKey(idempotencyKey);
        String url = DeliverableService.normalizeUrl(deliverableUrl);
        String notes = DeliverableService.normalizeNotes(submissionNotes);
        // An empty file part counts as no file.
        byte[] bytes = file == null || file.isEmpty() ? null : file.getBytes();
        DeliverableService.requireProof(bytes != null, url);

        String safeName = null;
        String safeType = null;
        String filePart = "";
        if (bytes != null) {
            DeliverableService.validateFileBytes(bytes);
            safeName = DeliverableService.sanitizeFileName(file.getOriginalFilename());
            safeType = DeliverableService.normalizeContentType(file.getContentType());
            filePart = safeName + ":" + safeType + ":"
                    + HexFormat.of().formatHex(DeliverableService.computeSha256(bytes));
        }
        // Length-prefixed so that a link and notes can never be re-split into the same text.
        String linkPart = url == null && notes == null ? ""
                : "\n" + (url == null ? 0 : url.length()) + ":" + (url == null ? "" : url) + (notes == null ? "" : notes);
        byte[] requestHash = IdempotencyStore.sha256("UPLOAD_DELIVERABLE", id, filePart + linkPart);
        String fileName = safeName;
        String contentType = safeType;

        return idempotentExecutor.execute(
                userId,
                validKey,
                requestHash,
                () -> deliverableService.uploadDeliverable(
                        userId, id, validKey, requestHash, fileName, contentType, bytes, url, notes));
    }

    @PostMapping("/{id}/approve")
    public ResponseEntity<String> approveMilestone(@PathVariable long id,
                                                   @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                                   @RequestBody(required = false) String rawBody,
                                                   HttpServletRequest request) {
        return executeIdempotent(id, idempotencyKey, "APPROVE", rawBody, request,
                (userId, validKey, requestHash) -> escrowService.approveMilestone(userId, id, validKey, requestHash));
    }

    @PostMapping("/{id}/request-changes")
    public ResponseEntity<String> requestChanges(@PathVariable long id,
                                                 @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                                 @RequestBody(required = false) String rawBody,
                                                 HttpServletRequest request) {
        return executeIdempotent(id, idempotencyKey, "REQUEST_CHANGES", rawBody, request,
                (userId, validKey, requestHash) -> escrowService.requestChanges(userId, id, validKey, requestHash));
    }

    @PostMapping("/{id}/reclaim")
    public ResponseEntity<String> reclaimMilestone(@PathVariable long id,
                                                   @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
                                                   @RequestBody(required = false) String rawBody,
                                                   HttpServletRequest request) {
        return executeIdempotent(id, idempotencyKey, "RECLAIM", rawBody, request,
                (userId, validKey, requestHash) -> escrowService.reclaimOverdueMilestone(userId, id, validKey, requestHash));
    }

    @FunctionalInterface
    private interface IdempotentAction {
        IdempotencyStore.IdempotentResponse run(long userId, String validKey, byte[] requestHash);
    }

    private ResponseEntity<String> executeIdempotent(long milestoneId,
                                                     String idempotencyKey,
                                                     String operation,
                                                     String rawBody,
                                                     HttpServletRequest request,
                                                     IdempotentAction action) {
        long userId = currentUserId(request);
        String validKey = IdempotencyStore.requireValidKey(idempotencyKey);
        byte[] requestHash = IdempotencyStore.sha256(operation, milestoneId, rawBody);
        Supplier<IdempotencyStore.IdempotentResponse> supplier = () -> action.run(userId, validKey, requestHash);
        return idempotentExecutor.execute(userId, validKey, requestHash, supplier);
    }

    private long currentUserId(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        return (Long) session.getAttribute(SessionConstants.USER_ID);
    }
}
