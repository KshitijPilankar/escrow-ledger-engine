package com.example.escrow;

import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.domain.UserRole;
import com.example.escrow.ledger.AccountRow;
import com.example.escrow.ledger.AccountType;
import com.example.escrow.ledger.DisputeDao;
import com.example.escrow.ledger.InspectorDao;
import com.example.escrow.scheduler.AutoReleaseJob;
import com.example.escrow.service.AuthService;
import com.example.escrow.service.DeliverableService;
import com.example.escrow.service.EscrowService;
import com.example.escrow.web.AuthController;
import com.example.escrow.web.ContractController;
import com.example.escrow.web.ErrorResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.ParameterizedTypeReference;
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
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class Day5GovernanceIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private AutoReleaseJob autoReleaseJob;

    @Autowired
    private AuthService authService;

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
        return login(email, "Secret@123");
    }

    private AuthSession seedAndLogin(String prefix, UserRole role) {
        String email = prefix + "-" + UUID.randomUUID() + "@example.test";
        authService.seedUserIfMissing(email, "Secret@123", prefix + " User", role);
        return login(email, "Secret@123");
    }

    private AuthSession login(String email, String password) {
        ResponseEntity<AuthController.LoginResponse> loginRes = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", email, "password", password),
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
                        "title", "Day 5 Contract",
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
        return contractId;
    }

    private long addAndFundMilestone(AuthSession client, long contractId, String title, long amountPaise) {
        Instant dueAt = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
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
        return milestoneId;
    }

    private void submitDeliverable(AuthSession freelancer, long milestoneId) {
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        headers.add(HttpHeaders.COOKIE, freelancer.cookie());
        headers.add("X-CSRF-Token", freelancer.csrfToken());
        headers.set("Idempotency-Key", "sub-" + UUID.randomUUID());

        byte[] bytes = "Work artifact".getBytes(StandardCharsets.UTF_8);
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", new ByteArrayResource(bytes) {
            @Override
            public String getFilename() {
                return "artifact.txt";
            }
        });

        ResponseEntity<DeliverableService.DeliverableDto> res = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/deliverables",
                new HttpEntity<>(body, headers),
                DeliverableService.DeliverableDto.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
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
    void autoReleaseJobReleasesExpiredAndSkipsActiveReviewWindow() {
        AuthSession client = registerAndLogin("ar-client", "CLIENT");
        AuthSession freelancer = registerAndLogin("ar-freelancer", "FREELANCER");
        long contractId = createActiveContract(client, freelancer);

        long expiredM = addAndFundMilestone(client, contractId, "Expired M", 300_000L);
        long activeM = addAndFundMilestone(client, contractId, "Active M", 200_000L);

        submitDeliverable(freelancer, expiredM);
        submitDeliverable(freelancer, activeM);

        // Expire only expiredM
        jdbcTemplate.update(
                "UPDATE milestones SET review_deadline = TIMESTAMPADD(SECOND, -5, UTC_TIMESTAMP(6)) WHERE id = ?",
                expiredM);

        int released = autoReleaseJob.runAutoReleaseBatch();
        assertThat(released).isEqualTo(1);

        // expiredM is RELEASED with NULL actor_id in ledger_transactions and audit_log
        String expiredStatus = jdbcTemplate.queryForObject(
                "SELECT status FROM milestones WHERE id = ?", String.class, expiredM);
        assertThat(expiredStatus).isEqualTo(MilestoneStatus.RELEASED.name());

        Long ledgerActor = jdbcTemplate.queryForObject(
                "SELECT actor_id FROM ledger_transactions WHERE milestone_id = ? AND type = 'RELEASE'",
                Long.class, expiredM);
        assertThat(ledgerActor).isNull();

        Integer autoReleaseAuditCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM audit_log WHERE entity_type = 'MILESTONE' AND entity_id = ? " +
                        "AND action = 'AUTO_RELEASE' AND actor_id IS NULL AND from_status = 'SUBMITTED' AND to_status = 'RELEASED'",
                Integer.class, expiredM);
        assertThat(autoReleaseAuditCount).isEqualTo(1);

        // activeM stays SUBMITTED
        String activeStatus = jdbcTemplate.queryForObject(
                "SELECT status FROM milestones WHERE id = ?", String.class, activeM);
        assertThat(activeStatus).isEqualTo(MilestoneStatus.SUBMITTED.name());

        // Freelancer wallet credited 300_000
        ResponseEntity<EscrowService.WalletSummary> wallet = restTemplate.exchange(
                "/api/wallet", HttpMethod.GET, new HttpEntity<>(freelancer.headers()), EscrowService.WalletSummary.class);
        assertThat(wallet.getBody().balancePaise()).isEqualTo(300_000L);

        assertLedgerInvariants();
    }

    @Test
    void disputesAndArbitrationWorkAndInspectorEnforcesVisibility() {
        AuthSession client = registerAndLogin("disp-client", "CLIENT");
        AuthSession freelancer = registerAndLogin("disp-freelancer", "FREELANCER");
        AuthSession arbitrator = seedAndLogin("disp-arb", UserRole.ARBITRATOR);
        AuthSession admin = seedAndLogin("disp-admin", UserRole.ADMIN);

        long contractId = createActiveContract(client, freelancer);
        long m1 = addAndFundMilestone(client, contractId, "Dispute Refund M1", 400_000L);
        long m2 = addAndFundMilestone(client, contractId, "Dispute Release M2", 500_000L);
        long m3 = addAndFundMilestone(client, contractId, "Expired Dispute M3", 100_000L);

        // 1. Open dispute on FUNDED m1 -> arbitrator resolves with REFUND
        ResponseEntity<DisputeDao.DisputeRow> opened1 = restTemplate.postForEntity(
                "/api/milestones/" + m1 + "/disputes",
                new HttpEntity<>(Map.of("reason", "Missed initial scope"),
                        withIdempotencyKey(client.headers(), "d1-" + UUID.randomUUID())),
                DisputeDao.DisputeRow.class);
        assertThat(opened1.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(opened1.getBody().status()).isEqualTo("OPEN");
        long d1 = opened1.getBody().id();

        // Client cannot resolve dispute (403)
        ResponseEntity<ErrorResponse> forbiddenResolve = restTemplate.postForEntity(
                "/api/disputes/" + d1 + "/resolve",
                new HttpEntity<>(Map.of("resolution", "REFUND", "notes", "Self resolve"),
                        withIdempotencyKey(client.headers(), "bad-res-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(forbiddenResolve.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Arbitrator resolves d1 with REFUND
        ResponseEntity<DisputeDao.DisputeRow> resolved1 = restTemplate.postForEntity(
                "/api/disputes/" + d1 + "/resolve",
                new HttpEntity<>(Map.of("resolution", "REFUND", "notes", "Incomplete"),
                        withIdempotencyKey(arbitrator.headers(), "res1-" + UUID.randomUUID())),
                DisputeDao.DisputeRow.class);
        assertThat(resolved1.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resolved1.getBody().status()).isEqualTo("RESOLVED");
        assertThat(resolved1.getBody().resolution()).isEqualTo("REFUND");

        // 2. Freelancer submits m2, client disputes within window -> arbitrator resolves with RELEASE
        submitDeliverable(freelancer, m2);
        ResponseEntity<DisputeDao.DisputeRow> opened2 = restTemplate.postForEntity(
                "/api/milestones/" + m2 + "/disputes",
                new HttpEntity<>(Map.of("reason", "Quality check"),
                        withIdempotencyKey(freelancer.headers(), "d2-" + UUID.randomUUID())),
                DisputeDao.DisputeRow.class);
        assertThat(opened2.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long d2 = opened2.getBody().id();

        ResponseEntity<DisputeDao.DisputeRow> resolved2 = restTemplate.postForEntity(
                "/api/disputes/" + d2 + "/resolve",
                new HttpEntity<>(Map.of("resolution", "RELEASE", "notes", "Work meets spec"),
                        withIdempotencyKey(arbitrator.headers(), "res2-" + UUID.randomUUID())),
                DisputeDao.DisputeRow.class);
        assertThat(resolved2.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(resolved2.getBody().resolution()).isEqualTo("RELEASE");

        // 3. Dispute after expired review window on m3 -> 409 Conflict
        submitDeliverable(freelancer, m3);
        jdbcTemplate.update(
                "UPDATE milestones SET review_deadline = TIMESTAMPADD(SECOND, -5, UTC_TIMESTAMP(6)) WHERE id = ?",
                m3);
        ResponseEntity<ErrorResponse> expiredDispute = restTemplate.postForEntity(
                "/api/milestones/" + m3 + "/disputes",
                new HttpEntity<>(Map.of("reason", "Too late"),
                        withIdempotencyKey(client.headers(), "d3-exp-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(expiredDispute.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(expiredDispute.getBody().code()).isEqualTo("REVIEW_WINDOW_EXPIRED");

        // Verify wallet balances: client got 400_000 refund, freelancer got 500_000 release
        ResponseEntity<EscrowService.WalletSummary> clientWallet = restTemplate.exchange(
                "/api/wallet", HttpMethod.GET, new HttpEntity<>(client.headers()), EscrowService.WalletSummary.class);
        assertThat(clientWallet.getBody().balancePaise()).isEqualTo(400_000L);

        ResponseEntity<EscrowService.WalletSummary> freelancerWallet = restTemplate.exchange(
                "/api/wallet", HttpMethod.GET, new HttpEntity<>(freelancer.headers()), EscrowService.WalletSummary.class);
        assertThat(freelancerWallet.getBody().balancePaise()).isEqualTo(500_000L);

        // Verify Inspector APIs: party excludes EXTERNAL account and gets 403 on health
        ResponseEntity<List<AccountRow>> partyAccounts = restTemplate.exchange(
                "/api/inspector/accounts",
                HttpMethod.GET,
                new HttpEntity<>(client.headers()),
                new ParameterizedTypeReference<>() {});
        assertThat(partyAccounts.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(partyAccounts.getBody()).noneMatch(a -> a.type() == AccountType.EXTERNAL);

        ResponseEntity<ErrorResponse> partyHealth = restTemplate.exchange(
                "/api/inspector/health", HttpMethod.GET, new HttpEntity<>(client.headers()), ErrorResponse.class);
        assertThat(partyHealth.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Admin sees EXTERNAL account and healthy = true
        ResponseEntity<List<AccountRow>> adminAccounts = restTemplate.exchange(
                "/api/inspector/accounts",
                HttpMethod.GET,
                new HttpEntity<>(admin.headers()),
                new ParameterizedTypeReference<>() {});
        assertThat(adminAccounts.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(adminAccounts.getBody()).anyMatch(a -> a.type() == AccountType.EXTERNAL);

        ResponseEntity<InspectorDao.HealthStatus> adminHealth = restTemplate.exchange(
                "/api/inspector/health", HttpMethod.GET, new HttpEntity<>(admin.headers()), InspectorDao.HealthStatus.class);
        assertThat(adminHealth.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(adminHealth.getBody().healthy()).isTrue();
        assertThat(adminHealth.getBody().unbalancedTransactions()).isZero();
        assertThat(adminHealth.getBody().mismatchedAccounts()).isZero();

        // Demo endpoint returns 404 when dev profile is NOT active
        ResponseEntity<String> dev404 = restTemplate.postForEntity(
                "/api/dev/milestones/" + m3 + "/expire",
                new HttpEntity<>(Map.of("deadline", "REVIEW"), admin.headers()),
                String.class);
        assertThat(dev404.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        assertLedgerInvariants();
    }
}
