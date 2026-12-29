package com.example.escrow.config;

import com.example.escrow.security.DemoLogin;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * A database that once ran the dev profile still holds accounts with published passwords. In prod the demo
 * admin and arbitrator are switched off at every start, and so are the demo client and freelancer while the
 * demo login is off. Rows are kept: the ledger and audit log point at them.
 */
@Component
@Profile("prod")
@Order(1)
public class ProdAccountGuard implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(ProdAccountGuard.class);

    private final JdbcTemplate jdbc;
    private final DemoLogin demoLogin;

    public ProdAccountGuard(JdbcTemplate jdbc, DemoLogin demoLogin) {
        this.jdbc = jdbc;
        this.demoLogin = demoLogin;
    }

    @Override
    public void run(ApplicationArguments args) {
        int disabled = jdbc.update("UPDATE users SET active = FALSE WHERE active = TRUE AND email IN (?, ?)",
                "admin@escrow.test", "arbitrator@escrow.test");
        // The demo pair follows the switch, so turning the demo back on restores them.
        jdbc.update("UPDATE users SET active = ? WHERE email IN (?, ?)",
                demoLogin.enabled(), DemoLogin.CLIENT_EMAIL, DemoLogin.FREELANCER_EMAIL);
        if (disabled > 0) {
            log.warn("Switched off {} seeded privileged account(s) left over from the dev profile", disabled);
        }
    }
}
