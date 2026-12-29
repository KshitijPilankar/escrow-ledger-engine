package com.example.escrow.config;

import com.example.escrow.domain.UserRole;
import com.example.escrow.security.DemoLogin;
import com.example.escrow.service.AuthService;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Creates the two demo accounts when the demo login is on. Their passwords are random and never shown:
 * visitors sign in by role. Runs after the dev seeder, which gives local accounts known passwords.
 */
@Component
@Order(2)
public class DemoAccountSeeder implements ApplicationRunner {

    private final DemoLogin demoLogin;
    private final AuthService authService;

    public DemoAccountSeeder(DemoLogin demoLogin, AuthService authService) {
        this.demoLogin = demoLogin;
        this.authService = authService;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (!demoLogin.enabled()) {
            return;
        }
        authService.seedUserIfMissing(DemoLogin.CLIENT_EMAIL, UUID.randomUUID().toString(), "Aarav Mehta", UserRole.CLIENT);
        authService.seedUserIfMissing(DemoLogin.FREELANCER_EMAIL, UUID.randomUUID().toString(), "Priya Nair", UserRole.FREELANCER);
    }
}
