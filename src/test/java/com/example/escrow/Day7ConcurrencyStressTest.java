package com.example.escrow;

import com.example.escrow.ledger.InspectorDao;
import com.example.escrow.web.AuthController;
import com.example.escrow.web.ContractController;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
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

/**
 * Day 7 signature concurrency tests.
 *
 * <p>Deliberately NOT {@code @Transactional}: every request commits for real, so racing threads see
 * each other's rows in {@code escrow_test}. The scheduler is off ({@code escrow.scheduling.enabled=false}
 * in the test profile). After every test the ledger invariants must hold: no unbalanced transaction,
 * no account whose balance differs from the sum of its entries, and a zero-sum ledger overall.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class Day7ConcurrencyStressTest {

    private static final int AWAIT_SECONDS = 60;

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private InspectorDao inspectorDao;

    private record AuthSession(long userId, String email, HttpHeaders headers) {
    }

    private record Setup(AuthSession client, AuthSession freelancer, long contractId, List<Long> milestoneIds) {
    }

    // ---------------------------------------------------------------- invariants (e)

    @AfterEach
    void ledgerInvariantsHoldAfterEveryTest() {
        Integer unbalanced = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM (
                    SELECT lt.id
                    FROM ledger_transactions lt
                    JOIN ledger_entries le ON le.transaction_id = lt.id
                    GROUP BY lt.id
                    HAVING SUM(le.amount_paise) <> 0
                ) t
                """, Integer.class);
        Integer drift = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM accounts a
                WHERE a.balance_paise <> COALESCE((
                    SELECT SUM(le.amount_paise) FROM ledger_entries le WHERE le.account_id = a.id
                ), 0)
                """, Integer.class);
        Long totalBalance = jdbcTemplate.queryForObject(
                "SELECT COALESCE(SUM(balance_paise), 0) FROM accounts", Long.class);
        Integer entriesPerTx = jdbcTemplate.queryForObject("""
                SELECT COUNT(*) FROM (
                    SELECT transaction_id FROM ledger_entries
                    GROUP BY transaction_id HAVING COUNT(*) <> 2
                ) t
                """, Integer.class);

        assertThat(unbalanced).as("unbalanced_transactions").isZero();
        assertThat(drift).as("balance_drift").isZero();
        assertThat(totalBalance).as("sum of all account balances (zero-sum ledger)").isZero();
        assertThat(entriesPerTx).as("transactions without exactly two entries").isZero();

        InspectorDao.HealthStatus health = inspectorDao.checkHealth();
        assertThat(health.unbalancedTransactions()).isZero();
        assertThat(health.mismatchedAccounts()).isZero();
        assertThat(health.healthy()).isTrue();
    }

    // ---------------------------------------------------------------- (a) 50 parallel approvals

    @Test
    void fiftyParallelApprovalsReleaseExactlyOnce() throws Exception {
        long amount = 750_000L;
        Setup s = setupContract(1, amount);
        long milestoneId = s.milestoneIds().get(0);
        fundAndSubmit(s, milestoneId);

        long freelancerBefore = walletBalance(s.freelancer().userId());
        int threads = 50;

        List<Callable<ResponseEntity<String>>> tasks = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            String key = "approve-" + i + "-" + UUID.randomUUID();
            tasks.add(() -> post("/api/milestones/" + milestoneId + "/approve", "{}", s.client(), key));
        }
        List<ResponseEntity<String>> results = raceAll(tasks);

        long ok = results.stream().filter(r -> r.getStatusCode() == HttpStatus.OK).count();
        long conflict = results.stream().filter(r -> r.getStatusCode() == HttpStatus.CONFLICT).count();
        assertThat(ok).as("successful approvals").isEqualTo(1);
        assertThat(conflict).as("conflicting approvals").isEqualTo(threads - 1);
        assertThat(results).noneMatch(r -> r.getStatusCode().is5xxServerError());

        assertThat(countLedger(milestoneId, "RELEASE")).isEqualTo(1);
        assertThat(countLedger(milestoneId, "REFUND")).isZero();
        assertThat(walletBalance(s.freelancer().userId())).isEqualTo(freelancerBefore + amount);
        assertThat(escrowBalance(milestoneId)).isZero();
        assertThat(milestoneStatus(milestoneId)).isEqualTo("RELEASED");
        assertThat(contractStatus(s.contractId())).isEqualTo("COMPLETED");
    }

    // ---------------------------------------------------------------- (b) approve vs dispute x100

    @Test
    void approveVersusDisputeRaceNeverProducesTwoOutcomes() throws Exception {
        long amount = 120_000L;
        int rounds = 100;
        Setup s = setupContract(rounds, amount);

        int releasedWins = 0;
        int disputedWins = 0;

        for (int round = 0; round < rounds; round++) {
            long milestoneId = s.milestoneIds().get(round);
            fundAndSubmit(s, milestoneId);

            String approveKey = "race-approve-" + UUID.randomUUID();
            String disputeKey = "race-dispute-" + UUID.randomUUID();
            List<Callable<ResponseEntity<String>>> tasks = List.of(
                    () -> post("/api/milestones/" + milestoneId + "/approve", "{}", s.client(), approveKey),
                    () -> post("/api/milestones/" + milestoneId + "/disputes",
                            "{\"reason\":\"Race round, work is incomplete\"}", s.freelancer(), disputeKey));
            List<ResponseEntity<String>> results = raceAll(tasks);
            ResponseEntity<String> approve = results.get(0);
            ResponseEntity<String> dispute = results.get(1);

            String ctx = "round " + round + " approve=" + approve.getStatusCode() + " dispute=" + dispute.getStatusCode();
            assertThat(approve.getStatusCode().is5xxServerError()).as(ctx).isFalse();
            assertThat(dispute.getStatusCode().is5xxServerError()).as(ctx).isFalse();

            boolean approveWon = approve.getStatusCode() == HttpStatus.OK;
            boolean disputeWon = dispute.getStatusCode() == HttpStatus.CREATED;
            assertThat(approveWon ^ disputeWon).as("exactly one winner, " + ctx).isTrue();
            if (approveWon) {
                assertThat(dispute.getStatusCode()).as(ctx).isEqualTo(HttpStatus.CONFLICT);
                assertThat(milestoneStatus(milestoneId)).as(ctx).isEqualTo("RELEASED");
                assertThat(countLedger(milestoneId, "RELEASE")).as(ctx).isEqualTo(1);
                assertThat(countDisputes(milestoneId)).as(ctx).isZero();
                assertThat(escrowBalance(milestoneId)).as(ctx).isZero();
                releasedWins++;
            } else {
                assertThat(approve.getStatusCode()).as(ctx).isEqualTo(HttpStatus.CONFLICT);
                assertThat(milestoneStatus(milestoneId)).as(ctx).isEqualTo("DISPUTED");
                assertThat(countLedger(milestoneId, "RELEASE")).as(ctx).isZero();
                assertThat(countDisputes(milestoneId)).as(ctx).isEqualTo(1);
                assertThat(escrowBalance(milestoneId)).as(ctx).isEqualTo(amount);
                disputedWins++;
            }
        }

        assertThat(releasedWins + disputedWins).isEqualTo(rounds);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM milestones WHERE contract_id = ? AND status NOT IN ('RELEASED','DISPUTED')",
                Integer.class, s.contractId())).isZero();
        System.out.printf("[Day7] approve-vs-dispute x%d -> approve won %d, dispute won %d%n",
                rounds, releasedWins, disputedWins);
    }

    /**
     * Regression for the bug the race test exposed: approve/reclaim used only the transition matrix,
     * which also allows DISPUTED -> RELEASED/REFUNDED (meant for the arbitrator).
     */
    @Test
    void clientCannotApproveOrReclaimADisputedMilestone() throws Exception {
        Setup s = setupContract(2, 90_000L);
        long submitted = s.milestoneIds().get(0);
        long funded = s.milestoneIds().get(1);
        fundAndSubmit(s, submitted);
        assertThat(post("/api/milestones/" + funded + "/fund", "{}", s.client(), "fund-" + UUID.randomUUID())
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        for (long id : List.of(submitted, funded)) {
            ResponseEntity<String> dispute = post("/api/milestones/" + id + "/disputes",
                    "{\"reason\":\"Contested\"}", s.freelancer(), "dispute-" + UUID.randomUUID());
            assertThat(dispute.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        }
        // Make the FUNDED-then-DISPUTED milestone overdue past the 48 h grace period.
        jdbcTemplate.update("UPDATE milestones SET due_at = TIMESTAMPADD(HOUR, -72, UTC_TIMESTAMP(6)) WHERE id = ?", funded);

        ResponseEntity<String> approve = post("/api/milestones/" + submitted + "/approve", "{}",
                s.client(), "approve-" + UUID.randomUUID());
        assertThat(approve.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        ResponseEntity<String> reclaim = post("/api/milestones/" + funded + "/reclaim", "{}",
                s.client(), "reclaim-" + UUID.randomUUID());
        assertThat(reclaim.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);

        assertThat(milestoneStatus(submitted)).isEqualTo("DISPUTED");
        assertThat(milestoneStatus(funded)).isEqualTo("DISPUTED");
        assertThat(escrowBalance(submitted)).isEqualTo(90_000L);
        assertThat(escrowBalance(funded)).isEqualTo(90_000L);
        assertThat(countLedger(submitted, "RELEASE") + countLedger(funded, "REFUND")).isZero();
    }

    // ---------------------------------------------------------------- (c) duplicate idempotency key

    @Test
    void twentyParallelFundsWithSameIdempotencyKeyMoveMoneyOnce() throws Exception {
        long amount = 333_300L;
        Setup s = setupContract(1, amount);
        long milestoneId = s.milestoneIds().get(0);

        long externalBefore = externalBalance();
        String sharedKey = "dup-fund-" + UUID.randomUUID();
        int threads = 20;

        List<Callable<ResponseEntity<String>>> tasks = new ArrayList<>();
        for (int i = 0; i < threads; i++) {
            tasks.add(() -> post("/api/milestones/" + milestoneId + "/fund", "{}", s.client(), sharedKey));
        }
        List<ResponseEntity<String>> results = raceAll(tasks);

        assertThat(results).allMatch(r -> r.getStatusCode() == HttpStatus.OK,
                "every duplicate replays the stored 200");
        List<JsonNode> bodies = new ArrayList<>();
        for (ResponseEntity<String> r : results) {
            bodies.add(objectMapper.readTree(r.getBody()));
        }
        assertThat(bodies.stream().distinct().count()).as("distinct response bodies").isEqualTo(1);
        assertThat(bodies.get(0).get("status").asText()).isEqualTo("FUNDED");

        assertThat(countLedger(milestoneId, "FUND")).isEqualTo(1);
        assertThat(externalBalance()).isEqualTo(externalBefore - amount);
        assertThat(escrowBalance(milestoneId)).isEqualTo(amount);
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM idempotency_keys WHERE user_id = ? AND idem_key = ?",
                Integer.class, s.client().userId(), sharedKey)).isEqualTo(1);
    }

    // ---------------------------------------------------------------- (d) final milestones race

    @Test
    void twoFinalMilestonesApprovedTogetherCompleteTheContract() throws Exception {
        int rounds = 10;
        for (int round = 0; round < rounds; round++) {
            long amount1 = 200_000L;
            Setup s = setupContract(2, amount1);
            long m1 = s.milestoneIds().get(0);
            long m2 = s.milestoneIds().get(1);
            fundAndSubmit(s, m1);
            fundAndSubmit(s, m2);
            assertThat(contractStatus(s.contractId())).isEqualTo("ACTIVE");

            long freelancerBefore = walletBalance(s.freelancer().userId());
            String key1 = "final-1-" + UUID.randomUUID();
            String key2 = "final-2-" + UUID.randomUUID();
            List<ResponseEntity<String>> results = raceAll(List.of(
                    () -> post("/api/milestones/" + m1 + "/approve", "{}", s.client(), key1),
                    () -> post("/api/milestones/" + m2 + "/approve", "{}", s.client(), key2)));

            String ctx = "round " + round;
            assertThat(results).as(ctx).allMatch(r -> r.getStatusCode() == HttpStatus.OK, "both approvals succeed");
            assertThat(milestoneStatus(m1)).as(ctx).isEqualTo("RELEASED");
            assertThat(milestoneStatus(m2)).as(ctx).isEqualTo("RELEASED");
            assertThat(contractStatus(s.contractId())).as(ctx).isEqualTo("COMPLETED");
            assertThat(walletBalance(s.freelancer().userId())).as(ctx).isEqualTo(freelancerBefore + 2 * amount1);
            assertThat(countLedger(m1, "RELEASE")).as(ctx).isEqualTo(1);
            assertThat(countLedger(m2, "RELEASE")).as(ctx).isEqualTo(1);
        }
    }

    // ---------------------------------------------------------------- helpers: threading

    /** Starts every task behind a latch so they hit the server as simultaneously as possible. */
    private <T> List<T> raceAll(List<Callable<T>> tasks) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        try {
            CountDownLatch ready = new CountDownLatch(tasks.size());
            CountDownLatch go = new CountDownLatch(1);
            List<Future<T>> futures = new ArrayList<>();
            for (Callable<T> task : tasks) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    go.await(AWAIT_SECONDS, TimeUnit.SECONDS);
                    return task.call();
                }));
            }
            assertThat(ready.await(AWAIT_SECONDS, TimeUnit.SECONDS)).as("all threads ready").isTrue();
            go.countDown();
            List<T> results = new ArrayList<>();
            for (Future<T> f : futures) {
                results.add(f.get(AWAIT_SECONDS, TimeUnit.SECONDS));
            }
            return results;
        } finally {
            pool.shutdownNow();
        }
    }

    // ---------------------------------------------------------------- helpers: API

    private ResponseEntity<String> post(String path, String body, AuthSession actor, String idemKey) {
        HttpHeaders headers = new HttpHeaders();
        headers.putAll(actor.headers());
        headers.set("Idempotency-Key", idemKey);
        return restTemplate.postForEntity(path, new HttpEntity<>(body, headers), String.class);
    }

    private AuthSession registerAndLogin(String prefix, String role) {
        String email = prefix + "-" + UUID.randomUUID() + "@example.test";
        ResponseEntity<AuthController.UserSummary> reg = restTemplate.postForEntity(
                "/api/auth/register",
                Map.of("email", email, "password", "Secret@123", "fullName", prefix + " User", "role", role),
                AuthController.UserSummary.class);
        assertThat(reg.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ResponseEntity<AuthController.LoginResponse> login = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", email, "password", "Secret@123"),
                AuthController.LoginResponse.class);
        assertThat(login.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(login.getBody()).isNotNull();

        String cookie = login.getHeaders().getFirst(HttpHeaders.SET_COOKIE).split(";", 2)[0];
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        headers.add(HttpHeaders.COOKIE, cookie);
        headers.add("X-CSRF-Token", login.getBody().csrfToken());
        return new AuthSession(login.getBody().id(), email, headers);
    }

    /** Fresh client + freelancer, an ACTIVE contract and {@code milestones} PENDING_FUNDING milestones. */
    private Setup setupContract(int milestones, long amountPaise) {
        AuthSession client = registerAndLogin("client", "CLIENT");
        AuthSession freelancer = registerAndLogin("freelancer", "FREELANCER");

        ResponseEntity<ContractController.ContractSummary> created = restTemplate.postForEntity(
                "/api/contracts",
                new HttpEntity<>(Map.of("freelancerEmail", freelancer.email(), "title", "Stress contract",
                        "reviewWindowHours", 72), client.headers()),
                ContractController.ContractSummary.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long contractId = created.getBody().id();

        ResponseEntity<ContractController.ContractSummary> accepted = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/accept",
                new HttpEntity<>(null, freelancer.headers()),
                ContractController.ContractSummary.class);
        assertThat(accepted.getStatusCode()).isEqualTo(HttpStatus.OK);

        List<Long> ids = new ArrayList<>();
        Instant dueAt = Instant.now().plus(14, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        for (int i = 1; i <= milestones; i++) {
            ResponseEntity<ContractController.MilestoneResponse> ms = restTemplate.postForEntity(
                    "/api/contracts/" + contractId + "/milestones",
                    new HttpEntity<>(Map.of("title", "Milestone " + i, "description", "Stress",
                            "amountPaise", amountPaise, "dueAt", dueAt.toString()), client.headers()),
                    ContractController.MilestoneResponse.class);
            assertThat(ms.getStatusCode()).isEqualTo(HttpStatus.CREATED);
            ids.add(ms.getBody().id());
        }
        return new Setup(client, freelancer, contractId, ids);
    }

    /** PENDING_FUNDING -> FUNDED -> SUBMITTED through the real endpoints. */
    private void fundAndSubmit(Setup s, long milestoneId) {
        ResponseEntity<String> fund = post("/api/milestones/" + milestoneId + "/fund", "{}",
                s.client(), "fund-" + UUID.randomUUID());
        assertThat(fund.getStatusCode()).as("fund " + fund.getBody()).isEqualTo(HttpStatus.OK);

        HttpHeaders headers = new HttpHeaders();
        headers.putAll(s.freelancer().headers());
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        headers.set("Idempotency-Key", "upload-" + UUID.randomUUID());
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", new ByteArrayResource("deliverable".getBytes(StandardCharsets.UTF_8)) {
            @Override
            public String getFilename() {
                return "work.txt";
            }
        });
        ResponseEntity<String> upload = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/deliverables", new HttpEntity<>(body, headers), String.class);
        assertThat(upload.getStatusCode()).as("upload " + upload.getBody()).isIn(HttpStatus.OK, HttpStatus.CREATED);
        assertThat(milestoneStatus(milestoneId)).isEqualTo("SUBMITTED");
    }

    // ---------------------------------------------------------------- helpers: DB reads

    private long countLedger(long milestoneId, String type) {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM ledger_transactions WHERE milestone_id = ? AND type = ?",
                Long.class, milestoneId, type);
    }

    private long countDisputes(long milestoneId) {
        return jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM disputes WHERE milestone_id = ?", Long.class, milestoneId);
    }

    private long walletBalance(long userId) {
        return jdbcTemplate.queryForObject(
                "SELECT balance_paise FROM accounts WHERE type = 'WALLET' AND user_id = ?", Long.class, userId);
    }

    private long escrowBalance(long milestoneId) {
        return jdbcTemplate.queryForObject(
                "SELECT balance_paise FROM accounts WHERE type = 'ESCROW' AND milestone_id = ?",
                Long.class, milestoneId);
    }

    private long externalBalance() {
        return jdbcTemplate.queryForObject(
                "SELECT balance_paise FROM accounts WHERE type = 'EXTERNAL'", Long.class);
    }

    private String milestoneStatus(long milestoneId) {
        return jdbcTemplate.queryForObject(
                "SELECT status FROM milestones WHERE id = ?", String.class, milestoneId);
    }

    private String contractStatus(long contractId) {
        return jdbcTemplate.queryForObject(
                "SELECT status FROM contracts WHERE id = ?", String.class, contractId);
    }
}
