package com.example.escrow.dev;

import com.example.escrow.domain.UserRole;
import com.example.escrow.service.AuthService;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Component
@Profile("dev")
@Order(1)
public class DevDataSeeder implements ApplicationRunner {

    private final AuthService authService;

    public DevDataSeeder(AuthService authService) {
        this.authService = authService;
    }

    @Override
    public void run(ApplicationArguments args) {
        authService.seedUserIfMissing("admin@escrow.test", "Admin@1234", "Platform Admin", UserRole.ADMIN);
        authService.seedUserIfMissing("arbitrator@escrow.test", "Arbitrator@1234", "Rohan Kulkarni", UserRole.ARBITRATOR);
        authService.seedUserIfMissing("client@escrow.test", "Client@1234", "Aarav Mehta", UserRole.CLIENT);
        authService.seedUserIfMissing("freelancer@escrow.test", "Freelancer@1234", "Priya Nair", UserRole.FREELANCER);
    }
}
