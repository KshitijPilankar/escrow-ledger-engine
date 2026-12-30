package com.example.escrow;

import com.example.escrow.domain.MilestoneStatus;
import com.example.escrow.domain.UserRole;
import com.example.escrow.ledger.DisputeDao;
import com.example.escrow.service.AuthService;
import com.example.escrow.service.DeliverableService;
import com.example.escrow.web.AuthController;
import com.example.escrow.web.ContractController;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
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

/** A delivery can be a file, a link, or both, with optional notes. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("test")
class DeliverableLinkNotesIntegrationTest {

    private static final byte[] ARTIFACT = "Work artifact for review".getBytes(StandardCharsets.UTF_8);
    private static final String LINK = "https://staging.example.com/preview?build=7";

    @Autowired
    private TestRestTemplate restTemplate;

    @Autowired
    private AuthService authService;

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

    private record Funded(Session client, Session freelancer, long contractId, long milestoneId) {
    }

    @Test
    void linkOnlySubmissionIsStoredAndShownToClientAndArbitrator() {
        Funded f = funded("url");

        // The browser sends line breaks as CRLF.
        ResponseEntity<String> response = submit(f, null, "  " + LINK + "  ", "Home page done.\r\nLogin: demo");
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ContractController.MilestoneResponse seen = milestone(f.client(), f.contractId());
        assertThat(seen.status()).isEqualTo(MilestoneStatus.SUBMITTED);
        assertThat(seen.reviewDeadline()).isNotNull();
        assertThat(seen.deliverableUrl()).isEqualTo(LINK);
        assertThat(seen.submissionNotes()).isEqualTo("Home page done.\nLogin: demo");
        assertThat(seen.latestDeliverableId()).isNotNull();
        assertThat(seen.latestDeliverableName()).isNull();
        assertThat(seen.latestDeliverableSizeBytes()).isNull();
        assertThat(seen.latestDeliverableSha256()).isNull();

        // There is no file behind a link-only delivery.
        ResponseEntity<String> download = restTemplate.exchange(
                "/api/deliverables/" + seen.latestDeliverableId() + "/download",
                HttpMethod.GET, new HttpEntity<>(f.client().headers()), String.class);
        assertThat(download.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);

        ResponseEntity<String> disputed = restTemplate.postForEntity(
                "/api/milestones/" + f.milestoneId() + "/disputes",
                new HttpEntity<>(Map.of("reason", "The preview is missing two screens"), f.client().idempotentHeaders()),
                String.class);
        assertThat(disputed.getStatusCode()).isEqualTo(HttpStatus.CREATED);

        Session arbitrator = seed("url-arbitrator", UserRole.ARBITRATOR);
        ResponseEntity<List<DisputeDao.OpenDisputeView>> queue = restTemplate.exchange(
                "/api/disputes", HttpMethod.GET, new HttpEntity<>(arbitrator.headers()),
                new ParameterizedTypeReference<>() { });
        assertThat(queue.getBody())
                .filteredOn(d -> d.milestoneId() == f.milestoneId())
                .singleElement()
                .satisfies(d -> {
                    assertThat(d.deliverableUrl()).isEqualTo(LINK);
                    assertThat(d.submissionNotes()).startsWith("Home page done.");
                    assertThat(d.latestDeliverableName()).isNull();
                    assertThat(d.latestDeliverableSha256()).isNull();
                });
        ResponseEntity<List<DisputeDao.MilestoneDisputeView>> history = restTemplate.exchange(
                "/api/milestones/" + f.milestoneId() + "/disputes",
                HttpMethod.GET, new HttpEntity<>(arbitrator.headers()),
                new ParameterizedTypeReference<>() { });
        assertThat(history.getBody()).singleElement().satisfies(d -> {
            assertThat(d.deliverableUrl()).isEqualTo(LINK);
            assertThat(d.submissionNotes()).startsWith("Home page done.");
        });
    }

    @Test
    void fileAndLinkAreStoredTogether() {
        Funded f = funded("both");

        assertThat(submit(f, ARTIFACT, LINK, "Source is in the zip").getStatusCode()).isEqualTo(HttpStatus.CREATED);

        ContractController.MilestoneResponse seen = milestone(f.client(), f.contractId());
        assertThat(seen.latestDeliverableName()).isEqualTo("artifact.txt");
        assertThat(seen.latestDeliverableSizeBytes()).isEqualTo(ARTIFACT.length);
        assertThat(seen.deliverableUrl()).isEqualTo(LINK);
        assertThat(seen.submissionNotes()).isEqualTo("Source is in the zip");

        ResponseEntity<byte[]> download = restTemplate.exchange(
                "/api/deliverables/" + seen.latestDeliverableId() + "/download",
                HttpMethod.GET, new HttpEntity<>(f.client().headers()), byte[].class);
        assertThat(download.getBody()).isEqualTo(ARTIFACT);
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "javascript:alert(1)",
            "JavaScript://%0Aalert(1)",
            "data:text/html,<script>alert(1)</script>",
            "file:///etc/passwd",
            "ftp://example.com/build.zip",
            "staging.example.com",
            "//staging.example.com",
            "https:///no-host",
            "https://bank.example.com@evil.example/",
            "https://exa mple.com/"
    })
    void anythingButAPlainWebLinkIsRejected(String url) {
        Funded f = funded("bad");

        // Refused even when a valid file comes with it.
        ResponseEntity<String> response = submit(f, ARTIFACT, url, null);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
        assertThat(response.getBody()).contains("INVALID_URL");
        assertThat(milestone(f.client(), f.contractId()).status()).isEqualTo(MilestoneStatus.FUNDED);
    }

    @Test
    void emptySubmissionAndOverlongFieldsAreRejected() {
        Funded f = funded("empty");

        assertThat(submit(f, null, "   ", "Notes alone are not proof").getBody()).contains("EMPTY_SUBMISSION");
        assertThat(submit(f, new byte[0], null, null).getBody()).contains("EMPTY_SUBMISSION");
        assertThat(submit(f, null, "https://example.com/" + "a".repeat(481), null).getBody()).contains("INVALID_URL");
        assertThat(submit(f, null, LINK, "a".repeat(2001)).getBody()).contains("NOTES_TOO_LONG");
        assertThat(milestone(f.client(), f.contractId()).status()).isEqualTo(MilestoneStatus.FUNDED);

        // Both limits are inclusive.
        String longest = "https://example.com/" + "a".repeat(480);
        assertThat(submit(f, null, longest, "a".repeat(2000)).getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    void retryReplaysAndAChangedLinkUnderTheSameKeyIsRefused() {
        Funded f = funded("retry");
        HttpHeaders headers = f.freelancer().idempotentHeaders();

        ResponseEntity<String> first = submit(f.milestoneId(), headers, null, LINK, null);
        ResponseEntity<String> replay = submit(f.milestoneId(), headers, null, LINK, null);
        ResponseEntity<String> changed = submit(f.milestoneId(), headers, null, LINK + "&v=2", null);

        assertThat(first.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(replay.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(changed.getStatusCode().is4xxClientError()).isTrue();
        assertThat(changed.getBody()).contains("IDEMPOTENCY_CONFLICT");
    }

    /* ---- submission ---- */

    private Funded funded(String prefix) {
        Session client = register(prefix + "-client", "CLIENT");
        Session freelancer = register(prefix + "-freelancer", "FREELANCER");
        long contractId = createContract(client, freelancer);
        accept(contractId, freelancer);
        long milestoneId = addMilestone(client, contractId, futureDue());
        fund(client, milestoneId);
        return new Funded(client, freelancer, contractId, milestoneId);
    }

    private ResponseEntity<String> submit(Funded f, byte[] file, String url, String notes) {
        return submit(f.milestoneId(), f.freelancer().idempotentHeaders(), file, url, notes);
    }

    private ResponseEntity<String> submit(long milestoneId, HttpHeaders headers, byte[] file, String url, String notes) {
        headers.setContentType(MediaType.MULTIPART_FORM_DATA);
        MultiValueMap<String, Object> body = new LinkedMultiValueMap<>();
        if (file != null) {
            body.add("file", new ByteArrayResource(file) {
                @Override
                public String getFilename() {
                    return "artifact.txt";
                }
            });
        }
        if (url != null) {
            body.add("deliverableUrl", url);
        }
        if (notes != null) {
            body.add("submissionNotes", notes);
        }
        return restTemplate.postForEntity(
                "/api/milestones/" + milestoneId + "/deliverables", new HttpEntity<>(body, headers), String.class);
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

    private ContractController.MilestoneResponse milestone(Session viewer, long contractId) {
        ResponseEntity<ContractController.ContractDetailResponse> response = restTemplate.exchange(
                "/api/contracts/" + contractId, HttpMethod.GET, new HttpEntity<>(viewer.headers()),
                ContractController.ContractDetailResponse.class);
        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        return response.getBody().milestones().get(0);
    }
}
