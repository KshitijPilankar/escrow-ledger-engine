package com.example.escrow.dev;

import com.example.escrow.domain.Contract;
import com.example.escrow.domain.UserRole;
import com.example.escrow.security.DemoLogin;
import com.example.escrow.service.ContractService;
import com.example.escrow.service.DeliverableService;
import com.example.escrow.service.DisputeService;
import com.example.escrow.service.EscrowService;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Sample contracts for the demo accounts only (client@escrow.test with freelancer@escrow.test), so a
 * fresh database has something to show. Signed-up users are never touched.
 *
 * <p>Runs only while the demo client has no contracts, in one transaction, so a restart never
 * duplicates and a failure leaves nothing half-seeded. Everything goes through the normal services,
 * which keeps the ledger and audit log consistent. Turn off with {@code escrow.demo.seed=false}.
 */
@Component
@Order(3)
@ConditionalOnProperty(name = "escrow.demo.seed", havingValue = "true", matchIfMissing = true)
public class DemoContractSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoContractSeeder.class);

    private final ContractService contracts;
    private final EscrowService escrow;
    private final DeliverableService deliverables;
    private final DisputeService disputes;
    private final JdbcTemplate jdbc;
    private final EntityManager entityManager;
    private final TransactionTemplate transaction;
    /** Dev, or a deployment with the demo login on. */
    private final boolean wanted;

    public DemoContractSeeder(ContractService contracts,
                              EscrowService escrow,
                              DeliverableService deliverables,
                              DisputeService disputes,
                              JdbcTemplate jdbc,
                              EntityManager entityManager,
                              PlatformTransactionManager transactionManager,
                              DemoLogin demoLogin,
                              Environment environment) {
        this.wanted = demoLogin.enabled() || environment.acceptsProfiles(Profiles.of("dev"));
        this.contracts = contracts;
        this.escrow = escrow;
        this.deliverables = deliverables;
        this.disputes = disputes;
        this.jdbc = jdbc;
        this.entityManager = entityManager;
        this.transaction = new TransactionTemplate(transactionManager);
        // The money services run at READ_COMMITTED and join this transaction.
        this.transaction.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!wanted) {
            return;
        }
        try {
            transaction.executeWithoutResult(status -> seedIfEmpty());
        } catch (RuntimeException e) {
            // Sample data must never stop the application from starting.
            log.error("Demo contracts were not seeded", e);
        }
    }

    private void seedIfEmpty() {
        // The row lock makes a second instance starting at the same time wait, then see the contracts.
        Long client = demoUserId("client@escrow.test", "CLIENT");
        Long freelancer = demoUserId("freelancer@escrow.test", "FREELANCER");
        if (client == null || freelancer == null) {
            return;
        }
        Integer existing = jdbc.queryForObject(
                "SELECT COUNT(*) FROM contracts WHERE client_id = ?", Integer.class, client);
        if (existing != null && existing > 0) {
            return;
        }

        long retouching = contract(client, freelancer, "Winter catalogue photo retouching", 72);
        long products = milestone(retouching, client, "Retouch 40 product photos",
                "Background clean-up, colour correction and shadows. Web and print sizes.", 24_000, 5);
        long lifestyle = milestone(retouching, client, "Retouch 25 lifestyle photos",
                "Skin tones, colour grading and consistent crops for the catalogue spreads.", 28_000, 9);
        fund(client, products);
        submit(freelancer, products, "product-photos-contact-sheet.pdf");
        approve(client, products);
        fund(client, lifestyle);
        submit(freelancer, lifestyle, "lifestyle-photos-contact-sheet.pdf");
        disputes.openDispute(client, lifestyle, key(), hash(),
                "Nine of the 25 photos are cropped at 1:1 instead of the 4:5 we agreed, so they do not fit "
                        + "the catalogue pages. I asked Priya to redo them and we do not agree on who should "
                        + "cover the extra work.");

        long branding = contract(client, freelancer, "Brand identity and website for Kaveri Coffee", 120);
        long moodboard = milestone(branding, client, "Discovery and moodboard",
                "Two directions with colours, type and reference photography.", 18_000, 3);
        long logo = milestone(branding, client, "Logo and brand guidelines",
                "Final logo set in SVG and PDF, plus a 12-page guideline document.", 32_000, 7);
        long design = milestone(branding, client, "Homepage and product page design",
                "Desktop and mobile layouts in Figma, ready for build.", 45_000, 18);
        milestone(branding, client, "Website build and launch",
                "Responsive build, speed check and handover notes.", 55_000, 34);
        fund(client, moodboard);
        submit(freelancer, moodboard, "kaveri-moodboard.pdf");
        approve(client, moodboard);
        fund(client, logo);
        submit(freelancer, logo, "kaveri-brand-guidelines-v1.pdf");
        fund(client, design);

        log.info("Seeded the demo contracts for client@escrow.test");
    }

    private Long demoUserId(String email, String role) {
        List<Long> ids = jdbc.queryForList(
                "SELECT id FROM users WHERE email = ? AND role = ? FOR UPDATE", Long.class, email, role);
        return ids.isEmpty() ? null : ids.get(0);
    }

    private long contract(long client, long freelancer, String title, int reviewWindowHours) {
        Contract contract = contracts.createContract(
                client, UserRole.CLIENT, "freelancer@escrow.test", title, reviewWindowHours);
        contracts.acceptContract(contract.getId(), freelancer, UserRole.FREELANCER);
        // The money services read with plain JDBC, so ACTIVE has to reach the database now.
        entityManager.flush();
        return contract.getId();
    }

    private long milestone(long contract, long client, String title, String description,
                           long rupees, int dueInDays) {
        return contracts.addMilestone(contract, client, title, description, rupees * 100,
                Instant.now().plus(Duration.ofDays(dueInDays))).getId();
    }

    private void fund(long client, long milestone) {
        escrow.fundMilestone(client, milestone, key(), hash());
    }

    private void approve(long client, long milestone) {
        escrow.approveMilestone(client, milestone, key(), hash());
    }

    private void submit(long freelancer, long milestone, String fileName) {
        deliverables.uploadDeliverable(freelancer, milestone, key(), hash(),
                fileName, "application/pdf", samplePdf(fileName), null, null);
    }

    private static String key() {
        return UUID.randomUUID().toString();
    }

    private static byte[] hash() {
        return DeliverableService.computeSha256(key().getBytes(StandardCharsets.UTF_8));
    }

    /** A one-page PDF naming the file, so a download from the demo opens. */
    private static byte[] samplePdf(String title) {
        String text = "BT /F1 16 Tf 72 760 Td (Sample deliverable: " + title + ") Tj ET";
        List<String> objects = List.of(
                "<< /Type /Catalog /Pages 2 0 R >>",
                "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
                "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R "
                        + "/Resources << /Font << /F1 5 0 R >> >> >>",
                "<< /Length " + text.length() + " >>\nstream\n" + text + "\nendstream",
                "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");

        StringBuilder pdf = new StringBuilder("%PDF-1.4\n");
        StringBuilder offsets = new StringBuilder();
        for (int i = 0; i < objects.size(); i++) {
            offsets.append(String.format(Locale.ROOT, "%010d 00000 n \n", pdf.length()));
            pdf.append(i + 1).append(" 0 obj\n").append(objects.get(i)).append("\nendobj\n");
        }
        int xref = pdf.length();
        int size = objects.size() + 1;
        pdf.append("xref\n0 ").append(size).append("\n0000000000 65535 f \n").append(offsets)
                .append("trailer\n<< /Size ").append(size).append(" /Root 1 0 R >>\nstartxref\n")
                .append(xref).append("\n%%EOF\n");
        return pdf.toString().getBytes(StandardCharsets.US_ASCII);
    }
}
