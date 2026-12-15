package com.example.escrow.config;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/**
 * Switches on {@code @Scheduled} processing (the auto-release job). On by default; tests set
 * {@code escrow.scheduling.enabled=false} and call the job directly.
 */
@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "escrow.scheduling.enabled", havingValue = "true", matchIfMissing = true)
public class SchedulingConfig {
}
