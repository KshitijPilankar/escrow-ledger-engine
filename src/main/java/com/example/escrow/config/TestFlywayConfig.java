package com.example.escrow.config;

import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.SQLException;

@Configuration
@Profile("test")
public class TestFlywayConfig {

    @Bean
    public FlywayMigrationStrategy cleanMigrateStrategy(DataSource dataSource) {
        return flyway -> {
            String catalog = resolveCatalog(dataSource);
            if (catalog == null || !catalog.endsWith("_test")) {
                throw new IllegalStateException(
                        "Safety guard: refusing to run Flyway clean on non-test database: " + catalog);
            }
            flyway.clean();
            flyway.migrate();
        };
    }

    private String resolveCatalog(DataSource dataSource) {
        try (Connection conn = dataSource.getConnection()) {
            return conn.getCatalog();
        } catch (SQLException ex) {
            throw new IllegalStateException("Failed to inspect database catalog before Flyway clean", ex);
        }
    }
}
