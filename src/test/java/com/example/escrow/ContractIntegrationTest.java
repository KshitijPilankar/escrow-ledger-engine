package com.example.escrow;

import com.example.escrow.domain.ContractStatus;
import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.web.AuthController;
import com.example.escrow.web.ContractController;
import com.example.escrow.web.ErrorResponse;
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
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class ContractIntegrationTest {

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private record AuthSession(Long userId, String email, HttpHeaders headers) {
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

    @Test
    void clientCreatesFreelancerAcceptsAndClientAddsMilestonesWithEscrowAccounts() {
        AuthSession client = registerAndLogin("client", "CLIENT");
        AuthSession freelancer = registerAndLogin("freelancer", "FREELANCER");

        // 1. Client creates contract -> DRAFT
        ResponseEntity<ContractController.ContractSummary> createRes = restTemplate.postForEntity(
                "/api/contracts",
                new HttpEntity<>(Map.of(
                        "freelancerEmail", freelancer.email(),
                        "title", "Landing page",
                        "reviewWindowHours", 72
                ), client.headers()),
                ContractController.ContractSummary.class);
        assertThat(createRes.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        ContractController.ContractSummary contract = createRes.getBody();
        assertThat(contract).isNotNull();
        assertThat(contract.status()).isEqualTo(ContractStatus.DRAFT);
        assertThat(contract.clientId()).isEqualTo(client.userId());
        assertThat(contract.freelancerId()).isEqualTo(freelancer.userId());

        // 2. Freelancer accepts -> ACTIVE
        ResponseEntity<ContractController.ContractSummary> acceptRes = restTemplate.postForEntity(
                "/api/contracts/" + contract.id() + "/accept",
                new HttpEntity<>(null, freelancer.headers()),
                ContractController.ContractSummary.class);
        assertThat(acceptRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(acceptRes.getBody()).isNotNull();
        assertThat(acceptRes.getBody().status()).isEqualTo(ContractStatus.ACTIVE);

        // 3. Client adds two milestones -> sequential seq + ESCROW account per milestone
        Instant due1 = Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
        Instant due2 = Instant.now().plus(14, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);

        ResponseEntity<ContractController.MilestoneResponse> m1Res = restTemplate.postForEntity(
                "/api/contracts/" + contract.id() + "/milestones",
                new HttpEntity<>(Map.of(
                        "title", "Wireframes",
                        "description", "Five screens",
                        "amountPaise", 500000L,
                        "dueAt", due1.toString()
                ), client.headers()),
                ContractController.MilestoneResponse.class);
        assertThat(m1Res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        ContractController.MilestoneResponse m1 = m1Res.getBody();
        assertThat(m1).isNotNull();
        assertThat(m1.seq()).isEqualTo(1);
        assertThat(m1.status()).isEqualTo(MilestoneStatus.PENDING_FUNDING);
        assertThat(m1.amountPaise()).isEqualTo(500000L);

        ResponseEntity<ContractController.MilestoneResponse> m2Res = restTemplate.postForEntity(
                "/api/contracts/" + contract.id() + "/milestones",
                new HttpEntity<>(Map.of(
                        "title", "Final Build",
                        "description", "Responsive HTML/CSS",
                        "amountPaise", 1000000L,
                        "dueAt", due2.toString()
                ), client.headers()),
                ContractController.MilestoneResponse.class);
        assertThat(m2Res.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        ContractController.MilestoneResponse m2 = m2Res.getBody();
        assertThat(m2).isNotNull();
        assertThat(m2.seq()).isEqualTo(2);

        // Verify ESCROW account rows exist with balance_paise = 0
        Integer escrow1 = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM accounts WHERE type = 'ESCROW' AND milestone_id = ? AND balance_paise = 0",
                Integer.class, m1.id());
        Integer escrow2 = jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM accounts WHERE type = 'ESCROW' AND milestone_id = ? AND balance_paise = 0",
                Integer.class, m2.id());
        assertThat(escrow1).isEqualTo(1);
        assertThat(escrow2).isEqualTo(1);

        // 4. GET /api/contracts/{id} returns ordered milestones
        ResponseEntity<ContractController.ContractDetailResponse> detailRes = restTemplate.exchange(
                "/api/contracts/" + contract.id(),
                HttpMethod.GET,
                new HttpEntity<>(freelancer.headers()),
                ContractController.ContractDetailResponse.class);
        assertThat(detailRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(detailRes.getBody()).isNotNull();
        assertThat(detailRes.getBody().milestones())
                .extracting(ContractController.MilestoneResponse::seq)
                .containsExactly(1, 2);

        // 5. GET /api/contracts lists the contract for both parties
        ResponseEntity<List<ContractController.ContractSummary>> listRes = restTemplate.exchange(
                "/api/contracts",
                HttpMethod.GET,
                new HttpEntity<>(client.headers()),
                new ParameterizedTypeReference<>() {});
        assertThat(listRes.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(listRes.getBody()).isNotNull();
        assertThat(listRes.getBody())
                .extracting(ContractController.ContractSummary::id)
                .contains(contract.id());
    }

    @Test
    void negativeContractAndMilestoneRules() {
        AuthSession client = registerAndLogin("client", "CLIENT");
        AuthSession freelancer = registerAndLogin("freelancer", "FREELANCER");
        AuthSession otherFreelancer = registerAndLogin("other-fl", "FREELANCER");
        AuthSession outsider = registerAndLogin("outsider", "CLIENT");

        // Freelancer trying to create a contract -> 403
        ResponseEntity<ErrorResponse> flCreateRes = restTemplate.postForEntity(
                "/api/contracts",
                new HttpEntity<>(Map.of(
                        "freelancerEmail", otherFreelancer.email(),
                        "title", "Unauthorized",
                        "reviewWindowHours", 72
                ), freelancer.headers()),
                ErrorResponse.class);
        assertThat(flCreateRes.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Self-contract -> 422
        ResponseEntity<ErrorResponse> selfRes = restTemplate.postForEntity(
                "/api/contracts",
                new HttpEntity<>(Map.of(
                        "freelancerEmail", client.email(),
                        "title", "Self Contract",
                        "reviewWindowHours", 72
                ), client.headers()),
                ErrorResponse.class);
        assertThat(selfRes.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);

        // Create valid contract
        ContractController.ContractSummary contract = restTemplate.postForEntity(
                "/api/contracts",
                new HttpEntity<>(Map.of(
                        "freelancerEmail", freelancer.email(),
                        "title", "API Integration",
                        "reviewWindowHours", 72
                ), client.headers()),
                ContractController.ContractSummary.class).getBody();
        assertThat(contract).isNotNull();

        // Wrong freelancer trying to accept -> 403
        ResponseEntity<ErrorResponse> wrongAcceptRes = restTemplate.postForEntity(
                "/api/contracts/" + contract.id() + "/accept",
                new HttpEntity<>(null, otherFreelancer.headers()),
                ErrorResponse.class);
        assertThat(wrongAcceptRes.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Non-party viewing contract -> 403
        ResponseEntity<ErrorResponse> outsiderViewRes = restTemplate.exchange(
                "/api/contracts/" + contract.id(),
                HttpMethod.GET,
                new HttpEntity<>(outsider.headers()),
                ErrorResponse.class);
        assertThat(outsiderViewRes.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        // Assigned freelancer accepts -> 200 ACTIVE
        ResponseEntity<ContractController.ContractSummary> acceptRes = restTemplate.postForEntity(
                "/api/contracts/" + contract.id() + "/accept",
                new HttpEntity<>(null, freelancer.headers()),
                ContractController.ContractSummary.class);
        assertThat(acceptRes.getStatusCode()).isEqualTo(HttpStatus.OK);

        // Accepting an already ACTIVE contract -> 409 INVALID_TRANSITION
        ResponseEntity<ErrorResponse> reAcceptRes = restTemplate.postForEntity(
                "/api/contracts/" + contract.id() + "/accept",
                new HttpEntity<>(null, freelancer.headers()),
                ErrorResponse.class);
        assertThat(reAcceptRes.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(reAcceptRes.getBody()).isNotNull();
        assertThat(reAcceptRes.getBody().code()).isEqualTo("INVALID_TRANSITION");
    }
}
