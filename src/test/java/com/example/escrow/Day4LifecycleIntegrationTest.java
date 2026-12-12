package com.example.escrow;

import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.service.DeliverableService;
import com.example.escrow.service.EscrowService;
import com.example.escrow.web.AuthController;
import com.example.escrow.web.ContractController;
import com.example.escrow.web.ErrorResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class Day4LifecycleIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private record AuthSession(long userId, String email, HttpHeaders headers, String cookie, String csrfToken) {
    }

    private AuthSession registerAndLogin(String prefix, String role) {
        String email = prefix + "-" + UUID.randomUUID() + "@example.test";
        ResponseEntity<AuthController.UserSummary> regRes = restTemplate.postForEntity(
                "/api/auth/register",
                Map.of(
                        "email", email,
                        "password", "Secret@123",
                        "fullName", prefix + " User",
                        "role", role
                ),
                AuthController.UserSummary.class);
        assertThat(regRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<AuthController.LoginResponse> loginRes = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", email, "password", "Secret@123"),
                AuthController.LoginResponse.class);
        assertThat(loginRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(loginRes.getBody()).isNotNull();

        String cookie = loginRes.getHeaders().getFirst(HttpHeaders.SET_COOKIE).split(";", 2)[0];
        String csrf = loginRes.getBody().csrfToken();
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.add(HttpHeaders.COOKIE, cookie);
        headers.add("X-CSRF-Token", csrf);
        return new AuthSession(loginRes.getBody().id(), email, headers, cookie, csrf);
    }

    private HttpHeaders withIdempotencyKey(HttpHeaders base, String idemKey) {
        HttpHeaders copy = new HttpHeaders();
        copy.putAll(base);
        copy.set("Idempotency-Key", idemKey);
        return copy;
    }

    private long createActiveContract(AuthSession client, AuthSession freelancer) {
        ResponseEntity<ContractController.ContractSummary> created = restTemplate.postForEntity(
                "/api/contracts",
                new HttpEntity<>(Map.of(
                        "freelancerEmail", freelancer.email(),
                        "title", "Day 4 Contract",
                        "reviewWindowHours", 72
                ), client.headers()),
                ContractController.ContractSummary.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long contractId = created.getBody().id();

        ResponseEntity<ContractController.ContractSummary> accepted = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/accept",
                new HttpEntity<>(null, freelancer.headers()),
                ContractController.ContractSummary.class);
        assertThat(accepted.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(accepted.getBody().status()).isEqualTo(ContractStatus.ACTIVE);
        return contractId;
    }

    private long addAndFundMilestone(AuthSession client, long contractId, String title, long amountPaise, Instant dueAt) {
        ResponseEntity<ContractController.MilestoneResponse> added = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/milestones",
                new HttpEntity<>(Map.of(
                        "title", title,
                        "description", "Work for " + title,
                        "amountPaise", amountPaise,
                        "dueAt", dueAt.toString()
                ), client.headers()),
                ContractController.MilestoneResponse.class);
        assertThat(added.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long milestoneId = added.getBody().id();

        ResponseEntity<EscrowService.MilestoneDto> funded = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "fund-" + UUID.randomUUID())),
                EscrowService.MilestoneDto.class);
        assertThat(funded.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(funded.getBody().status()).isEqualTo(MilestoneStatus.FUNDED);
        return milestoneId;
    }

    private ResponseEntity<DeliverableService.DeliverableDto> uploadDeliverable(AuthSession actor,
                                                                                long milestoneId,
                                                                                String fileName,
                                                                                byte[] bytes,
                                                                                String idemKey) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        headers.add(HttpHeaders.COOKIE, actor.cookie());
        headers.add("X-CSRF-Token", actor.csrfToken());
        headers.set("Idempotency-Key", idemKey);

        ByteArrayResource resource = new ByteArrayResource(bytes) {
            @Override
            public String getFilename() {
                return fileName;
            }
        };
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", resource);

        return restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/deliverables",
                new HttpEntity<>(body, headers),
                DeliverableService.DeliverableDto.class);
    }

    private void assertLedgerInvariants() {
        Integer unbalancedTx = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM (
                  SELECT lt.id
                  FROM ledger_transactions lt
                  JOIN ledger_entries le ON le.transaction_id = lt.id
                  GROUP BY lt.id
                  HAVING SUM(le.amount_paise) <> 0
                ) t
                """, Integer.class);
        assertThat(unbalancedTx).isZero();

        Integer mismatchedAccounts = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM accounts a
                LEFT JOIN (
                  SELECT account_id, SUM(amount_paise) AS entry_sum
                  FROM ledger_entries
                  GROUP BY account_id
                ) s ON s.account_id = a.id
                WHERE a.balance_paise <> COALESCE(s.entry_sum, 0)
                """, Integer.class);
        assertThat(mismatchedAccounts).isZero();
    }

    @Test
    void happyPathUploadDownloadApproveAndContractCompletion() throws Exception {
        AuthSession client = registerAndLogin("d4-client", "CLIENT");
        AuthSession freelancer = registerAndLogin("d4-freelancer", "FREELANCER");
        AuthSession outsider = registerAndLogin("d4-outsider", "CLIENT");

        long contractId = createActiveContract(client, freelancer);
        Instant dueAt = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        long m1 = addAndFundMilestone(client, contractId, "M1", 400_000L, dueAt);
        long m2 = addAndFundMilestone(client, contractId, "M2", 600_000L, dueAt);

        byte[] payload = "Final wireframes & specs v1".getBytes(StandardCharsets.UTF_8);
        String expectedSha256 = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(payload));

        // Client cannot upload deliverable (403)
        HttpHeaders clientMpHeaders = new HttpHeaders();
        clientMpHeaders.setContentType(MediaType.MULTIPART_FORM_DATA);
        clientMpHeaders.add(HttpHeaders.COOKIE, client.cookie());
        clientMpHeaders.add("X-CSRF-Token", client.csrfToken());
        clientMpHeaders.set("Idempotency-Key", "client-upload-" + UUID.randomUUID());
        MultiValueMap<String, Object> clientBody = new LinkedMultiValueMap<>();
        clientBody.add("file", new ByteArrayResource(payload) {
            @Override
            public String getFilename() {
                return "spec.txt";
            }
        });
        ResponseEntity<ErrorResponse> forbiddenUpload = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/deliverables",
                new HttpEntity<>(clientBody, clientMpHeaders),
                ErrorResponse.class);
        assertThat(forbiddenUpload.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Freelancer uploads deliverable for M1 (and replays with same idempotency key)
        String uploadKey = "upload-m1-" + UUID.randomUUID();
        ResponseEntity<DeliverableService.DeliverableDto> uploaded =
                uploadDeliverable(freelancer, m1, "wireframes.txt", payload, uploadKey);
        assertThat(uploaded.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(uploaded.getBody()).isNotNull();
        assertThat(uploaded.getBody().sha256()).isEqualTo(expectedSha256);
        assertThat(uploaded.getBody().sizeBytes()).isEqualTo(payload.length);
        assertThat(uploaded.getBody().milestoneStatus()).isEqualTo(MilestoneStatus.SUBMITTED);
        assertThat(uploaded.getBody().reviewDeadline()).isNotNull();
        long deliverableId = uploaded.getBody().id();

        ResponseEntity<DeliverableService.DeliverableDto> replayedUpload =
                uploadDeliverable(freelancer, m1, "wireframes.txt", payload, uploadKey);
        assertThat(replayedUpload.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(replayedUpload.getBody().id()).isEqualTo(deliverableId);

        // Outsider cannot download deliverable (403)
        ResponseEntity<ErrorResponse> outsiderDownload = restTemplate.exchange(
                "/api/deliverables/" + deliverableId + "/download",
                HttpMethod.GET,
                new HttpEntity<>(outsider.headers()),
                ErrorResponse.class);
        assertThat(outsiderDownload.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Client downloads deliverable and verifies attachment headers + bytes
        ResponseEntity<byte[]> downloaded = restTemplate.exchange(
                "/api/deliverables/" + deliverableId + "/download",
                HttpMethod.GET,
                new HttpEntity<>(client.headers()),
                byte[].class);
        assertThat(downloaded.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(downloaded.getHeaders().getFirst(HttpHeaders.CONTENT_DISPOSITION))
                .contains("attachment")
                .contains("wireframes.txt");
        assertThat(downloaded.getHeaders().getFirst("X-Content-Type-Options")).isEqualTo("nosniff");
        assertThat(downloaded.getBody()).isEqualTo(payload);

        // Freelancer cannot approve (403)
        ResponseEntity<ErrorResponse> freelancerApprove = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/approve",
                new HttpEntity<>(null, withIdempotencyKey(freelancer.headers(), "f-app-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(freelancerApprove.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Client approves M1 -> RELEASED, contract still ACTIVE (M2 is FUNDED)
        ResponseEntity<EscrowService.MilestoneDto> approvedM1 = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/approve",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "app-m1-" + UUID.randomUUID())),
                EscrowService.MilestoneDto.class);
        assertThat(approvedM1.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(approvedM1.getBody().status()).isEqualTo(MilestoneStatus.RELEASED);

        ResponseEntity<ContractController.ContractDetailResponse> contractMid = restTemplate.exchange(
                "/api/contracts/" + contractId,
                HttpMethod.GET,
                new HttpEntity<>(client.headers()),
                ContractController.ContractDetailResponse.class);
        assertThat(contractMid.getBody().status()).isEqualTo(ContractStatus.ACTIVE);

        // Upload & approve M2 -> contract transitions to COMPLETED
        byte[] payload2 = "M2 delivery".getBytes(StandardCharsets.UTF_8);
        ResponseEntity<DeliverableService.DeliverableDto> uploaded2 =
                uploadDeliverable(freelancer, m2, "m2.bin", payload2, "upload-m2-" + UUID.randomUUID());
        assertThat(uploaded2.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<EscrowService.MilestoneDto> approvedM2 = restTemplate.postForEntity(
                "/api/milestones/" + m2 + "/approve",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "app-m2-" + UUID.randomUUID())),
                EscrowService.MilestoneDto.class);
        assertThat(approvedM2.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(approvedM2.getBody().status()).isEqualTo(MilestoneStatus.RELEASED);

        // Freelancer wallet credited 400_000 + 600_000 = 1_000_000 paise
        ResponseEntity<EscrowService.WalletSummary> freelancerWallet = restTemplate.exchange(
                "/api/wallet",
                HttpMethod.GET,
                new HttpEntity<>(freelancer.headers()),
                EscrowService.WalletSummary.class);
        assertThat(freelancerWallet.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(freelancerWallet.getBody().balancePaise()).isEqualTo(1_000_000L);

        // Contract is now COMPLETED
        ResponseEntity<ContractController.ContractDetailResponse> contractDone = restTemplate.exchange(
                "/api/contracts/" + contractId,
                HttpMethod.GET,
                new HttpEntity<>(client.headers()),
                ContractController.ContractDetailResponse.class);
        assertThat(contractDone.getBody().status()).isEqualTo(ContractStatus.COMPLETED);

        assertLedgerInvariants();
    }

    @Test
    void requestChangesAllowedTwiceThenBlockedWith409AndExpiredReviewBlocked() {
        AuthSession client = registerAndLogin("rc-client", "CLIENT");
        AuthSession freelancer = registerAndLogin("rc-freelancer", "FREELANCER");
        long contractId = createActiveContract(client, freelancer);

        Instant initialDueAt = Instant.now().plus(3, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        long m1 = addAndFundMilestone(client, contractId, "M1", 250_000L, initialDueAt);

        byte[] work = "Draft 1".getBytes(StandardCharsets.UTF_8);

        // Submit 1 -> Request changes 1
        assertThat(uploadDeliverable(freelancer, m1, "d1.txt", work, "u1-" + UUID.randomUUID()).getStatusCode())
                .isEqualTo(HttpStatus.CREATED);
        ResponseEntity<EscrowService.MilestoneDto> rc1 = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/request-changes",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "rc1-" + UUID.randomUUID())),
                EscrowService.MilestoneDto.class);
        assertThat(rc1.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(rc1.getBody().status()).isEqualTo(MilestoneStatus.FUNDED);
        assertThat(rc1.getBody().revisionCount()).isEqualTo(1);
        assertThat(rc1.getBody().reviewDeadline()).isNull();
        assertThat(rc1.getBody().dueAt()).isEqualTo(initialDueAt.plus(72, ChronoUnit.HOURS));

        // Submit 2 -> Request changes 2
        assertThat(uploadDeliverable(freelancer, m1, "d2.txt", work, "u2-" + UUID.randomUUID()).getStatusCode())
                .isEqualTo(HttpStatus.CREATED);
        ResponseEntity<EscrowService.MilestoneDto> rc2 = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/request-changes",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "rc2-" + UUID.randomUUID())),
                EscrowService.MilestoneDto.class);
        assertThat(rc2.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(rc2.getBody().status()).isEqualTo(MilestoneStatus.FUNDED);
        assertThat(rc2.getBody().revisionCount()).isEqualTo(2);
        assertThat(rc2.getBody().dueAt()).isEqualTo(initialDueAt.plus(144, ChronoUnit.HOURS));

        // Submit 3 -> 3rd change request fails with 409
        assertThat(uploadDeliverable(freelancer, m1, "d3.txt", work, "u3-" + UUID.randomUUID()).getStatusCode())
                .isEqualTo(HttpStatus.CREATED);
        ResponseEntity<ErrorResponse> rc3 = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/request-changes",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "rc3-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(rc3.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(rc3.getBody().code()).isEqualTo("MAX_REVISIONS_REACHED");

        // Expired review_deadline blocks manual approve with 409
        jdbcTemplate.update(
                "UPDATE milestones SET review_deadline = TIMESTAMPADD(SECOND, -10, UTC_TIMESTAMP(6)) WHERE id = ?",
                m1);
        ResponseEntity<ErrorResponse> expiredApprove = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/approve",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "exp-app-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(expiredApprove.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(expiredApprove.getBody().code()).isEqualTo("REVIEW_WINDOW_EXPIRED");

        assertLedgerInvariants();
    }

    @Test
    void reclaimOverdueRespects48HourGracePeriodAndRefundsClient() {
        AuthSession client = registerAndLogin("reclaim-client", "CLIENT");
        AuthSession freelancer = registerAndLogin("reclaim-freelancer", "FREELANCER");
        long contractId = createActiveContract(client, freelancer);

        Instant futureDue = Instant.now().plus(2, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        long m1 = addAndFundMilestone(client, contractId, "Overdue M1", 350_000L, futureDue);

        // Before dueAt -> 409
        ResponseEntity<ErrorResponse> tooEarly = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/reclaim",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "rec-early-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(tooEarly.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(tooEarly.getBody().code()).isEqualTo("GRACE_PERIOD_ACTIVE");

        // 47h past dueAt (still within 48h grace period) -> 409
        jdbcTemplate.update(
                "UPDATE milestones SET due_at = TIMESTAMPADD(HOUR, -47, UTC_TIMESTAMP(6)) WHERE id = ?",
                m1);
        ResponseEntity<ErrorResponse> withinGrace = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/reclaim",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "rec-grace-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(withinGrace.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(withinGrace.getBody().code()).isEqualTo("GRACE_PERIOD_ACTIVE");

        // 49h past dueAt (past 48h grace period) -> 200 REFUNDED + client wallet credited + contract COMPLETED
        jdbcTemplate.update(
                "UPDATE milestones SET due_at = TIMESTAMPADD(HOUR, -49, UTC_TIMESTAMP(6)) WHERE id = ?",
                m1);
        ResponseEntity<EscrowService.MilestoneDto> reclaimed = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/reclaim",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "rec-ok-" + UUID.randomUUID())),
                EscrowService.MilestoneDto.class);
        assertThat(reclaimed.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(reclaimed.getBody().status()).isEqualTo(MilestoneStatus.REFUNDED);

        ResponseEntity<EscrowService.WalletSummary> clientWallet = restTemplate.exchange(
                "/api/wallet",
                HttpMethod.GET,
                new HttpEntity<>(client.headers()),
                EscrowService.WalletSummary.class);
        assertThat(clientWallet.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(clientWallet.getBody().balancePaise()).isEqualTo(350_000L);

        ResponseEntity<ContractController.ContractDetailResponse> contract = restTemplate.exchange(
                "/api/contracts/" + contractId,
                HttpMethod.GET,
                new HttpEntity<>(client.headers()),
                ContractController.ContractDetailResponse.class);
        assertThat(contract.getBody().status()).isEqualTo(ContractStatus.COMPLETED);

        assertLedgerInvariants();
    }
}
