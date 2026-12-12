package com.example.escrow;

import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.service.EscrowService;
import com.example.escrow.web.AuthController;
import com.example.escrow.web.ContractController;
import com.example.escrow.web.ErrorResponse;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class FundingAndLedgerIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    private record AuthSession(long userId, String email, HttpHeaders headers) {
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
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.add(HttpHeaders.COOKIE, cookie);
        headers.add("X-CSRF-Token", loginRes.getBody().csrfToken());
        return new AuthSession(loginRes.getBody().id(), email, headers);
    }

    private HttpHeaders withIdempotencyKey(HttpHeaders base, String idemKey) {
        HttpHeaders copy = new HttpHeaders();
        copy.putAll(base);
        copy.set("Idempotency-Key", idemKey);
        return copy;
    }

    private long createContract(AuthSession client, AuthSession freelancer) {
        ResponseEntity<ContractController.ContractSummary> res = restTemplate.postForEntity(
                "/api/contracts",
                new HttpEntity<>(Map.of(
                        "freelancerEmail", freelancer.email(),
                        "title", "Escrow Build",
                        "reviewWindowHours", 72
                ), client.headers()),
                ContractController.ContractSummary.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return res.getBody().id();
    }

    private void acceptContract(AuthSession freelancer, long contractId) {
        ResponseEntity<ContractController.ContractSummary> res = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/accept",
                new HttpEntity<>(null, freelancer.headers()),
                ContractController.ContractSummary.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(res.getBody().status()).isEqualTo(ContractStatus.ACTIVE);
    }

    private long addMilestone(AuthSession client, long contractId, long amountPaise) {
        Instant dueAt = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        ResponseEntity<ContractController.MilestoneResponse> res = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/milestones",
                new HttpEntity<>(Map.of(
                        "title", "Milestone 1",
                        "description", "Deliverables",
                        "amountPaise", amountPaise,
                        "dueAt", dueAt.toString()
                ), client.headers()),
                ContractController.MilestoneResponse.class);
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return res.getBody().id();
    }

    private long getExternalBalance() {
        return jdbcTemplate.queryForObject(
                "SELECT balance_paise FROM accounts WHERE type = 'EXTERNAL'",
                Long.class);
    }

    private long getEscrowBalance(long milestoneId) {
        return jdbcTemplate.queryForObject(
                "SELECT balance_paise FROM accounts WHERE type = 'ESCROW' AND milestone_id = ?",
                Long.class,
                milestoneId);
    }

    private void assertLedgerInvariants() {
        Integer unbalancedTxCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM (
                    SELECT lt.id
                    FROM ledger_transactions lt
                    JOIN ledger_entries le ON le.transaction_id = lt.id
                    GROUP BY lt.id
                    HAVING SUM(le.amount_paise) <> 0
                ) t
                """,
                Integer.class);
        assertThat(unbalancedTxCount).isZero();

        Integer mismatchedBalanceCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM accounts a
                WHERE a.balance_paise <> COALESCE((
                    SELECT SUM(le.amount_paise)
                    FROM ledger_entries le
                    WHERE le.account_id = a.id
                ), 0)
                """,
                Integer.class);
        assertThat(mismatchedBalanceCount).isZero();
    }

    @Test
    void fundMilestoneMovesMoneyAndPreservesLedgerInvariants() {
        AuthSession client = registerAndLogin("client", "CLIENT");
        AuthSession freelancer = registerAndLogin("freelancer", "FREELANCER");

        long contractId = createContract(client, freelancer);
        acceptContract(freelancer, contractId);
        long milestoneId = addMilestone(client, contractId, 500_000L);

        long externalBefore = getExternalBalance();
        assertThat(getEscrowBalance(milestoneId)).isZero();

        ResponseEntity<ContractController.MilestoneResponse> fundRes = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>("{}", withIdempotencyKey(client.headers(), "fund-" + UUID.randomUUID())),
                ContractController.MilestoneResponse.class);

        assertThat(fundRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(fundRes.getBody()).isNotNull();
        assertThat(fundRes.getBody().status()).isEqualTo(MilestoneStatus.FUNDED);
        assertThat(fundRes.getBody().amountPaise()).isEqualTo(500_000L);

        assertThat(getExternalBalance()).isEqualTo(externalBefore - 500_000L);
        assertThat(getEscrowBalance(milestoneId)).isEqualTo(500_000L);

        Integer txCount = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM ledger_transactions WHERE milestone_id = ? AND type = 'FUND'",
                Integer.class,
                milestoneId);
        assertThat(txCount).isEqualTo(1);

        assertLedgerInvariants();
    }

    @Test
    void idempotencyReplaysSequentialAndParallelAndRejectsPayloadMismatch() throws Exception {
        AuthSession client = registerAndLogin("client", "CLIENT");
        AuthSession freelancer = registerAndLogin("freelancer", "FREELANCER");

        long contractId = createContract(client, freelancer);
        acceptContract(freelancer, contractId);
        long milestoneId = addMilestone(client, contractId, 250_000L);

        long externalBefore = getExternalBalance();
        String idemKey = "seq-key-" + UUID.randomUUID();

        // Sequential replay with identical payload
        ResponseEntity<String> first = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>("{}", withIdempotencyKey(client.headers(), idemKey)),
                String.class);
        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<String> second = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>("{}", withIdempotencyKey(client.headers(), idemKey)),
                String.class);
        assertThat(second.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(objectMapper.readTree(second.getBody()))
                .isEqualTo(objectMapper.readTree(first.getBody()));

        // Same key with different payload -> 422 IDEMPOTENCY_CONFLICT
        ResponseEntity<ErrorResponse> mismatch = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>("{\"note\":\"different\"}", withIdempotencyKey(client.headers(), idemKey)),
                ErrorResponse.class);
        assertThat(mismatch.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(mismatch.getBody()).isNotNull();
        assertThat(mismatch.getBody().code()).isEqualTo("IDEMPOTENCY_CONFLICT");

        assertThat(getExternalBalance()).isEqualTo(externalBefore - 250_000L);
        assertThat(getEscrowBalance(milestoneId)).isEqualTo(250_000L);

        // Parallel threads with the same new Idempotency-Key on a second milestone
        long milestone2Id = addMilestone(client, contractId, 150_000L);
        long externalBeforeM2 = getExternalBalance();
        String parallelKey = "par-key-" + UUID.randomUUID();
        int threads = 8;

        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch ready = new CountDownLatch(threads);
        CountDownLatch go = new CountDownLatch(1);
        List<Callable<ResponseEntity<String>>> tasks = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            tasks.add(() -> {
                ready.countDown();
                go.await(5, TimeUnit.SECONDS);
                return restTemplate.postForEntity(
                        "/api/milestones/" + milestone2Id + "/fund",
                        new HttpEntity<>("{}", withIdempotencyKey(client.headers(), parallelKey)),
                        String.class);
            });
        }
        List<Future<ResponseEntity<String>>> futures = new ArrayList<>();
        for (Callable<ResponseEntity<String>> task : tasks) {
            futures.add(pool.submit(task));
        }
        assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
        go.countDown();

        List<JsonNode> bodies = new ArrayList<>();
        for (Future<ResponseEntity<String>> f : futures) {
            ResponseEntity<String> r = f.get(15, TimeUnit.SECONDS);
            assertThat(r.getStatusCode()).isEqualTo(HttpStatus.OK);
            bodies.add(objectMapper.readTree(r.getBody()));
        }
        pool.shutdown();

        assertThat(bodies).hasSize(threads);
        assertThat(bodies.stream().distinct().count()).isEqualTo(1);
        assertThat(getExternalBalance()).isEqualTo(externalBeforeM2 - 150_000L);
        assertThat(getEscrowBalance(milestone2Id)).isEqualTo(150_000L);

        assertLedgerInvariants();
    }

    @Test
    void negativeFundingAndCancellationCasesReturnExpectedErrors() {
        AuthSession client = registerAndLogin("client", "CLIENT");
        AuthSession freelancer = registerAndLogin("freelancer", "FREELANCER");

        long contractId = createContract(client, freelancer);
        long milestoneId = addMilestone(client, contractId, 300_000L);

        // 1. Missing Idempotency-Key -> 422
        ResponseEntity<ErrorResponse> missingKey = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>("{}", client.headers()),
                ErrorResponse.class);
        assertThat(missingKey.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);

        // 2. Funding before freelancer accepts contract (DRAFT) -> 409
        ResponseEntity<ErrorResponse> draftFund = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>("{}", withIdempotencyKey(client.headers(), "draft-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(draftFund.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(draftFund.getBody().code()).isEqualTo("INVALID_TRANSITION");

        // Accept contract
        acceptContract(freelancer, contractId);

        // 3. Freelancer trying to fund -> 403
        ResponseEntity<ErrorResponse> freelancerFund = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>("{}", withIdempotencyKey(freelancer.headers(), "fl-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(freelancerFund.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Client funds milestone -> 200
        ResponseEntity<ContractController.MilestoneResponse> funded = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>("{}", withIdempotencyKey(client.headers(), "ok-" + UUID.randomUUID())),
                ContractController.MilestoneResponse.class);
        assertThat(funded.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(funded.getBody().status()).isEqualTo(MilestoneStatus.FUNDED);

        // 4. Funding twice with a different Idempotency-Key -> 409
        ResponseEntity<ErrorResponse> doubleFund = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>("{}", withIdempotencyKey(client.headers(), "dup-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(doubleFund.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(doubleFund.getBody().code()).isEqualTo("INVALID_TRANSITION");

        // 5. Cancelling a FUNDED milestone -> 409
        ResponseEntity<ErrorResponse> cancelFunded = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/cancel",
                new HttpEntity<>("{}", withIdempotencyKey(client.headers(), "can-" + UUID.randomUUID())),
                ErrorResponse.class);
        assertThat(cancelFunded.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(cancelFunded.getBody().code()).isEqualTo("INVALID_TRANSITION");

        assertLedgerInvariants();
    }

    @Test
    void cancelPendingMilestoneTransitionsContractAndWalletEndpointsWork() {
        AuthSession client = registerAndLogin("client", "CLIENT");
        AuthSession freelancer = registerAndLogin("freelancer", "FREELANCER");

        long contractId = createContract(client, freelancer);
        acceptContract(freelancer, contractId);
        long milestoneId = addMilestone(client, contractId, 100_000L);

        ResponseEntity<ContractController.MilestoneResponse> cancelRes = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/cancel",
                new HttpEntity<>("{}", withIdempotencyKey(client.headers(), "cancel-" + UUID.randomUUID())),
                ContractController.MilestoneResponse.class);
        assertThat(cancelRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(cancelRes.getBody().status()).isEqualTo(MilestoneStatus.CANCELLED);

        ResponseEntity<ContractController.ContractDetailResponse> detail = restTemplate.exchange(
                "/api/contracts/" + contractId,
                HttpMethod.GET,
                new HttpEntity<>(null, client.headers()),
                ContractController.ContractDetailResponse.class);
        assertThat(detail.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(detail.getBody().status()).isEqualTo(ContractStatus.CANCELLED);

        ResponseEntity<EscrowService.WalletSummary> walletRes = restTemplate.exchange(
                "/api/wallet",
                HttpMethod.GET,
                new HttpEntity<>(null, freelancer.headers()),
                EscrowService.WalletSummary.class);
        assertThat(walletRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(walletRes.getBody().userId()).isEqualTo(freelancer.userId());
        assertThat(walletRes.getBody().balancePaise()).isZero();

        ResponseEntity<List<Object>> entriesRes = restTemplate.exchange(
                "/api/wallet/entries",
                HttpMethod.GET,
                new HttpEntity<>(null, freelancer.headers()),
                new ParameterizedTypeReference<>() {});
        assertThat(entriesRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(entriesRes.getBody()).isEmpty();

        assertLedgerInvariants();
    }
}
