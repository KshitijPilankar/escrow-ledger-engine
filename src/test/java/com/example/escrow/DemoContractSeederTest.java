package com.example.escrow;

import com.example.escrow.dev.DemoContractSeeder;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = "escrow.demo.seed=true")
@ActiveProfiles({"test", "dev"})
class DemoContractSeederTest {

    @Autowired
    private DemoContractSeeder seeder;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void seedsTheDemoAccountsOnceWithABalancedLedger() {
        // Startup already seeded; a restart must change nothing.
        seeder.run(new DefaultApplicationArguments());

        assertThat(count("SELECT COUNT(*) FROM contracts")).isEqualTo(2);
        assertThat(jdbc.queryForList("SELECT status FROM milestones ORDER BY id", String.class))
                .isEqualTo(List.of("RELEASED", "DISPUTED", "RELEASED", "SUBMITTED", "FUNDED", "PENDING_FUNDING"));
        assertThat(count("SELECT COUNT(*) FROM ledger_transactions")).isEqualTo(7);
        assertThat(count("SELECT COALESCE(SUM(amount_paise), 0) FROM ledger_entries")).isZero();
        assertThat(count("SELECT balance_paise FROM accounts a JOIN users u ON u.id = a.user_id "
                + "WHERE u.email = 'freelancer@escrow.test'")).isEqualTo(4_200_000);
    }

    private long count(String sql) {
        return jdbc.queryForObject(sql, Long.class);
    }
}
