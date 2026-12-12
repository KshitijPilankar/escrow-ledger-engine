package com.example.escrow;

import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.service.DeliverableService;
import com.example.escrow.service.EscrowService;
import com.example.escrow.web.AuthController;
import com.example.escrow.web.ContractController;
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
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles({"test", "dev"})
class Day5DevDemoIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private record AuthSession(long userId, String email, HttpHeaders headers, String cookie, String csrfToken) {
    }

    private AuthSession login(String email, String password) {
        ResponseEntity<AuthController.LoginResponse> loginRes = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", email, "password", password),
                AuthController.LoginResponse.class);
        assertThat(loginRes.getStatusCode()).isEqualTo(HttpStatus.OK);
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

    @Test
    void devFastForwardReviewAndDueWorkEndToEnd() {
        AuthSession admin = login("admin@escrow.test", "Admin@1234");
        AuthSession client = login("client@escrow.test", "Client@1234");
        AuthSession freelancer = login("freelancer@escrow.test", "Freelancer@1234");

        ResponseEntity<ContractController.ContractSummary> created = restTemplate.postForEntity(
                "/api/contracts",
                new HttpEntity<>(Map.of(
                        "freelancerEmail", freelancer.email(),
                        "title", "Dev Fast-Forward Contract",
                        "reviewWindowHours", 72
                ), client.headers()),
                ContractController.ContractSummary.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        long contractId = created.getBody().id();

        restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/accept",
                new HttpEntity<>(null, freelancer.headers()),
                ContractController.ContractSummary.class);

        Instant futureDue = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        long mReview = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/milestones",
                new HttpEntity<>(Map.of("title", "M Review", "amountPaise", 150_000L, "dueAt", futureDue.toString()), client.headers()),
                ContractController.MilestoneResponse.class).getBody().id();
        long mDue = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/milestones",
                new HttpEntity<>(Map.of("title", "M Due", "amountPaise", 250_000L, "dueAt", futureDue.toString()), client.headers()),
                ContractController.MilestoneResponse.class).getBody().id();

        restTemplate.postForEntity("/api/milestones/" + mReview + "/fund",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "f1-" + UUID.randomUUID())),
                EscrowService.MilestoneDto.class);
        restTemplate.postForEntity("/api/milestones/" + mDue + "/fund",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "f2-" + UUID.randomUUID())),
                EscrowService.MilestoneDto.class);

        // Submit mReview
        HttpHeaders mp = new HttpHeaders();
        mp.setContentType(MediaType.MULTIPART_FORM_DATA);
        mp.add(HttpHeaders.COOKIE, freelancer.cookie());
        mp.add("X-CSRF-Token", freelancer.csrfToken());
        mp.set("Idempotency-Key", "sub-" + UUID.randomUUID());
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", new ByteArrayResource("demo".getBytes(StandardCharsets.UTF_8)) {
            @Override
            public String getFilename() {
                return "demo.txt";
            }
        });
        assertThat(restTemplate.postForEntity(
                "/api/milestones/" + mReview + "/deliverables",
                new HttpEntity<>(body, mp),
                DeliverableService.DeliverableDto.class).getStatusCode()).isEqualTo(HttpStatus.CREATED);

        // Fast-forward REVIEW -> immediately triggers AutoReleaseJob
        ResponseEntity<EscrowService.MilestoneDto> expiredReview = restTemplate.postForEntity(
                "/api/dev/milestones/" + mReview + "/expire",
                new HttpEntity<>(Map.of("deadline", "REVIEW"), admin.headers()),
                EscrowService.MilestoneDto.class);
        assertThat(expiredReview.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(expiredReview.getBody().status()).isEqualTo(MilestoneStatus.RELEASED);

        Integer demoExpireAudits = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM audit_log WHERE entity_type = 'MILESTONE' AND entity_id = ? AND action = 'DEMO_EXPIRE'",
                Integer.class, mReview);
        assertThat(demoExpireAudits).isEqualTo(1);

        // Fast-forward DUE -> client can immediately reclaim
        ResponseEntity<EscrowService.MilestoneDto> expiredDue = restTemplate.postForEntity(
                "/api/dev/milestones/" + mDue + "/expire",
                new HttpEntity<>(Map.of("deadline", "DUE"), admin.headers()),
                EscrowService.MilestoneDto.class);
        assertThat(expiredDue.getStatusCode()).isEqualTo(HttpStatus.OK);

        ResponseEntity<EscrowService.MilestoneDto> reclaimed = restTemplate.postForEntity(
                "/api/milestones/" + mDue + "/reclaim",
                new HttpEntity<>(null, withIdempotencyKey(client.headers(), "rec-" + UUID.randomUUID())),
                EscrowService.MilestoneDto.class);
        assertThat(reclaimed.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(reclaimed.getBody().status()).isEqualTo(MilestoneStatus.REFUNDED);

        ResponseEntity<ContractController.ContractDetailResponse> contract = restTemplate.exchange(
                "/api/contracts/" + contractId,
                HttpMethod.GET,
                new HttpEntity<>(client.headers()),
                ContractController.ContractDetailResponse.class);
        assertThat(contract.getBody().status()).isEqualTo(ContractStatus.COMPLETED);
    }
}
