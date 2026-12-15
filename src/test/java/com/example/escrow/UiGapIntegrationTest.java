package com.example.escrow;

import com.example.escrow.domain.UserRole;
import com.example.escrow.ledger.DisputeDao;
import com.example.escrow.ledger.InspectorDao;
import com.example.escrow.service.AuthService;
import com.example.escrow.service.DeliverableService;
import com.example.escrow.web.AuthController;
import com.example.escrow.web.ContractController;
import com.example.escrow.web.ErrorResponse;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.context.ApplicationContext;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.ScheduledAnnotationBeanPostProcessor;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** Regression tests for the fixes and endpoints listed in docs/UI_GAP_AUDIT.md. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class UiGapIntegrationTest {

    private static final byte[] ARTIFACT = "Work artifact for review".getBytes(StandardCharsets.UTF_8);

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private AuthService authService;

    @Autowired
    private ApplicationContext applicationContext;

    private record Session(long userId, String email, String cookie, String csrfToken) {
        HttpHeaders headers() {
            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.APPLICATION_JSON);
            headers.add(HttpHeaders.COOKIE, cookie);
            headers.add("X-CSRF-Token", csrfToken);
            return headers;
        }

        HttpHeaders idempotentHeaders() {
            HttpHeaders headers = headers();
            headers.set("Idempotency-Key", UUID.randomUUID().toString());
            return headers;
        }
    }

    @Test
    void contractCreationAcceptanceAndMilestonesAreAudited() {
        Session client = register("audit-client", "CLIENT");
        Session freelancer = register("audit-freelancer", "FREELANCER");
        Session outsider = register("audit-outsider", "CLIENT");

        long contractId = createContract(client, freelancer);
        accept(contractId, freelancer);
        long milestoneId = addMilestone(client, contractId, futureDue());

        assertThat(auditRows("CONTRACT", contractId))
                .containsExactly(
                        "CREATE_CONTRACT " + client.userId() + " null DRAFT",
                        "ACCEPT_CONTRACT " + freelancer.userId() + " DRAFT ACTIVE");
        assertThat(auditRows("MILESTONE", milestoneId))
                .containsExactly("ADD_MILESTONE " + client.userId() + " null PENDING_FUNDING");

        // A refused transition leaves no audit row behind.
        ResponseEntity<ErrorResponse> again = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/accept",
                new HttpEntity<>(null, freelancer.headers()),
                ErrorResponse.class);
        assertThat(again.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(auditRows("CONTRACT", contractId)).hasSize(2);

        // Parties see the contract events in the Inspector; outsiders do not.
        for (Session party : List.of(client, freelancer)) {
            assertThat(inspectorAudit(party))
                    .filteredOn(a -> a.entityType().equals("CONTRACT") && a.entityId() == contractId)
                    .extracting(InspectorDao.AuditViewRow::action)
                    .containsExactlyInAnyOrder("CREATE_CONTRACT", "ACCEPT_CONTRACT");
        }
        assertThat(inspectorAudit(outsider))
                .noneMatch(a -> a.entityType().equals("CONTRACT") && a.entityId() == contractId);
    }

    @Test
    void milestoneDueDateMustBeInTheFuture() {
        Session client = register("due-client", "CLIENT");
        Session freelancer = register("due-freelancer", "FREELANCER");
        long contractId = createContract(client, freelancer);

        ResponseEntity<ErrorResponse> past = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/milestones",
                new HttpEntity<>(milestoneBody(Instant.now().minus(1, ChronoUnit.MINUTES)), client.headers()),
                ErrorResponse.class);

        assertThat(past.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(past.getBody().code()).isEqualTo("VALIDATION_ERROR");
        assertThat(past.getBody().message()).contains("Due date must be in the future");
        assertThat(jdbcTemplate.queryForObject(
                "SELECT COUNT(*) FROM milestones WHERE contract_id = ?", Integer.class, contractId)).isZero();
    }

    @Test
    void disputeHistoryIsVisibleToPartiesArbitratorAndAdminOnly() {
        Session client = register("dsp-client", "CLIENT");
        Session freelancer = register("dsp-freelancer", "FREELANCER");
        Session outsider = register("dsp-outsider", "FREELANCER");
        Session arbitrator = seed("dsp-arbitrator", UserRole.ARBITRATOR);
        Session admin = seed("dsp-admin", UserRole.ADMIN);

        long contractId = createContract(client, freelancer);
        accept(contractId, freelancer);
        long milestoneId = addMilestone(client, contractId, futureDue());
        fund(client, milestoneId);
        submit(freelancer, milestoneId);

        assertThat(disputes(client, milestoneId)).isEmpty();

        ResponseEntity<String> opened = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/disputes",
                new HttpEntity<>(Map.of("reason", "Two screens are missing"), client.idempotentHeaders()),
                String.class);
        assertThat(opened.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        for (Session viewer : List.of(client, freelancer, arbitrator, admin)) {
            assertThat(disputes(viewer, milestoneId)).singleElement().satisfies(d -> {
                assertThat(d.status()).isEqualTo("OPEN");
                assertThat(d.reason()).isEqualTo("Two screens are missing");
                assertThat(d.resolution()).isNull();
                assertThat(d.resolvedByName()).isNull();
                assertThat(d.openedByName()).isEqualTo("dsp-client User");
                assertThat(d.latestDeliverableName()).isEqualTo("artifact.txt");
                assertThat(d.latestDeliverableSizeBytes()).isEqualTo(ARTIFACT.length);
                assertThat(d.latestDeliverableSha256()).isEqualTo(artifactSha256());
            });
        }

        // The arbitrator queue carries the same deliverable metadata (B2).
        ResponseEntity<List<DisputeDao.OpenDisputeView>> queue = restTemplate.exchange(
                "/api/disputes", HttpMethod.GET, new HttpEntity<>(arbitrator.headers()),
                new ParameterizedTypeReference<>() { });
        assertThat(queue.getBody())
                .filteredOn(d -> d.milestoneId() == milestoneId)
                .singleElement()
                .satisfies(d -> {
                    assertThat(d.latestDeliverableSizeBytes()).isEqualTo(ARTIFACT.length);
                    assertThat(d.latestDeliverableContentType()).isNotBlank();
                    assertThat(d.latestDeliverableSha256()).isEqualTo(artifactSha256());
                    assertThat(d.latestDeliverableUploadedAt()).isNotNull();
                });

        assertThat(getDisputes(outsider.headers(), milestoneId).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(getDisputes(new HttpHeaders(), milestoneId).getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(getDisputes(client.headers(), 999_999_999L).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        long disputeId = disputes(client, milestoneId).get(0).id();
        ResponseEntity<String> resolved = restTemplate.postForEntity(
                "/api/disputes/" + disputeId + "/resolve",
                new HttpEntity<>(Map.of("resolution", "REFUND", "notes", "Deliverable incomplete"),
                        arbitrator.idempotentHeaders()),
                String.class);
        assertThat(resolved.getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(disputes(freelancer, milestoneId)).singleElement().satisfies(d -> {
            assertThat(d.status()).isEqualTo("RESOLVED");
            assertThat(d.resolution()).isEqualTo("REFUND");
            assertThat(d.notes()).isEqualTo("Deliverable incomplete");
            assertThat(d.resolvedByName()).isEqualTo("dsp-arbitrator User");
            assertThat(d.resolvedAt()).isNotNull();
        });
        assertThat(milestone(client, contractId).latestDisputeStatus()).isEqualTo("RESOLVED");
    }

    @Test
    void contractDetailExposesDeliverableMetadata() {
        Session client = register("meta-client", "CLIENT");
        Session freelancer = register("meta-freelancer", "FREELANCER");
        long contractId = createContract(client, freelancer);
        accept(contractId, freelancer);
        long milestoneId = addMilestone(client, contractId, futureDue());
        fund(client, milestoneId);

        ContractController.MilestoneResponse before = milestone(client, contractId);
        assertThat(before.latestDeliverableId()).isNull();
        assertThat(before.latestDeliverableSizeBytes()).isNull();
        assertThat(before.latestDeliverableSha256()).isNull();
        assertThat(before.latestDisputeStatus()).isNull();

        submit(freelancer, milestoneId);

        ContractController.MilestoneResponse after = milestone(client, contractId);
        assertThat(after.latestDeliverableName()).isEqualTo("artifact.txt");
        assertThat(after.latestDeliverableSizeBytes()).isEqualTo(ARTIFACT.length);
        assertThat(after.latestDeliverableContentType()).isNotBlank();
        assertThat(after.latestDeliverableSha256()).isEqualTo(artifactSha256());
        assertThat(after.latestDeliverableUploadedAt()).isNotNull();
    }

    @Test
    void jspPagesAreReadAsUtf8() {
        ResponseEntity<String> login = restTemplate.getForEntity("/login", String.class);

        assertThat(login.getHeaders().getContentType().getCharset()).isEqualTo(StandardCharsets.UTF_8);
        assertThat(login.getBody()).contains("placeholder=\"••••••••\"");
    }

    @Test
    void schedulingCanBeSwitchedOff() {
        assertThat(applicationContext.getBeansOfType(ScheduledAnnotationBeanPostProcessor.class)).isEmpty();
    }

    /* ---- helpers ---- */

    private Session register(String prefix, String role) {
        String email = prefix + "-" + UUID.randomUUID() + "@example.test";
        ResponseEntity<AuthController.UserSummary> created = restTemplate.postForEntity(
                "/api/auth/register",
                Map.of("email", email, "password", "Secret@123", "fullName", prefix + " User", "role", role),
                AuthController.UserSummary.class);
        assertThat(created.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return login(email);
    }

    private Session seed(String prefix, UserRole role) {
        String email = prefix + "-" + UUID.randomUUID() + "@example.test";
        authService.seedUserIfMissing(email, "Secret@123", prefix + " User", role);
        return login(email);
    }

    private Session login(String email) {
        ResponseEntity<AuthController.LoginResponse> response = restTemplate.postForEntity(
                "/api/auth/login",
                Map.of("email", email, "password", "Secret@123"),
                AuthController.LoginResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        String cookie = response.getHeaders().getFirst(HttpHeaders.SET_COOKIE).split(";", 2)[0];
        return new Session(response.getBody().id(), email, cookie, response.getBody().csrfToken());
    }

    private long createContract(Session client, Session freelancer) {
        ResponseEntity<ContractController.ContractSummary> response = restTemplate.postForEntity(
                "/api/contracts",
                new HttpEntity<>(Map.of("freelancerEmail", freelancer.email(), "title", "Gap audit contract"),
                        client.headers()),
                ContractController.ContractSummary.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody().id();
    }

    private void accept(long contractId, Session freelancer) {
        ResponseEntity<ContractController.ContractSummary> response = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/accept",
                new HttpEntity<>(null, freelancer.headers()),
                ContractController.ContractSummary.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private static Instant futureDue() {
        return Instant.now().plus(7, ChronoUnit.DAYS).truncatedTo(ChronoUnit.SECONDS);
    }

    private static Map<String, Object> milestoneBody(Instant dueAt) {
        return Map.of("title", "Wireframes", "amountPaise", 500_000L, "dueAt", dueAt.toString());
    }

    private long addMilestone(Session client, long contractId, Instant dueAt) {
        ResponseEntity<ContractController.MilestoneResponse> response = restTemplate.postForEntity(
                "/api/contracts/" + contractId + "/milestones",
                new HttpEntity<>(milestoneBody(dueAt), client.headers()),
                ContractController.MilestoneResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        return response.getBody().id();
    }

    private void fund(Session client, long milestoneId) {
        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/fund",
                new HttpEntity<>(null, client.idempotentHeaders()),
                String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    private void submit(Session freelancer, long milestoneId) {
        HttpHeaders headers = freelancer.idempotentHeaders();
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        body.add("file", new ByteArrayResource(ARTIFACT) {
            @Override
            public String getFilename() {
                return "artifact.txt";
            }
        });
        ResponseEntity<String> response = restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/deliverables", new HttpEntity<>(body, headers), String.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    private static String artifactSha256() {
        return HexFormat.of().formatHex(DeliverableService.computeSha256(ARTIFACT));
    }

    private ResponseEntity<String> getDisputes(HttpHeaders headers, long milestoneId) {
        return restTemplate.exchange("/api/milestones/" + milestoneId + "/disputes",
                HttpMethod.GET, new HttpEntity<>(headers), String.class);
    }

    private List<DisputeDao.MilestoneDisputeView> disputes(Session viewer, long milestoneId) {
        ResponseEntity<List<DisputeDao.MilestoneDisputeView>> response = restTemplate.exchange(
                "/api/milestones/" + milestoneId + "/disputes",
                HttpMethod.GET, new HttpEntity<>(viewer.headers()),
                new ParameterizedTypeReference<>() { });
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }

    private ContractController.MilestoneResponse milestone(Session viewer, long contractId) {
        ResponseEntity<ContractController.ContractDetailResponse> response = restTemplate.exchange(
                "/api/contracts/" + contractId, HttpMethod.GET, new HttpEntity<>(viewer.headers()),
                ContractController.ContractDetailResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody().milestones().get(0);
    }

    private List<String> auditRows(String entityType, long entityId) {
        return jdbcTemplate.query(
                "SELECT action, actor_id, from_status, to_status FROM audit_log " +
                        "WHERE entity_type = ? AND entity_id = ? ORDER BY id",
                (rs, rowNum) -> rs.getString("action") + " " + rs.getLong("actor_id") + " "
                        + rs.getString("from_status") + " " + rs.getString("to_status"),
                entityType, entityId);
    }

    private List<InspectorDao.AuditViewRow> inspectorAudit(Session viewer) {
        ResponseEntity<List<InspectorDao.AuditViewRow>> response = restTemplate.exchange(
                "/api/inspector/audit", HttpMethod.GET, new HttpEntity<>(viewer.headers()),
                new ParameterizedTypeReference<>() { });
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody();
    }
}
