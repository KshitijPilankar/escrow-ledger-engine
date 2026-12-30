package com.example.escrow.mail;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;

@Configuration
public class MailConfig {

    @Bean
    public EmailSender emailSender(ObjectMapper objectMapper,
                                   Environment environment,
                                   @Value("${escrow.mail.brevo-api-key:}") String apiKey,
                                   @Value("${escrow.mail.from-email:}") String fromEmail,
                                   @Value("${escrow.mail.from-name:}") String fromName) {
        boolean prod = environment.acceptsProfiles(Profiles.of("prod"));
        if (apiKey.isBlank()) {
            LoggerFactory.getLogger(MailConfig.class).warn(prod
                    ? "Email is off: set BREVO_API_KEY and MAIL_FROM_EMAIL, or sign-in codes cannot be delivered"
                    : "BREVO_API_KEY is not set: emails are written to this log instead of being sent");
            return new LogEmailSender(!prod);
        }
        if (fromEmail.isBlank()) {
            throw new IllegalStateException("MAIL_FROM_EMAIL is required when BREVO_API_KEY is set");
        }
        return new BrevoEmailSender(objectMapper, apiKey.trim(), fromEmail.trim(), fromName.trim());
    }
}
