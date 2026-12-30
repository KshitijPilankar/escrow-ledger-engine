package com.example.escrow.mail;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;

/** Brevo's transactional email REST API, over the JDK's own HTTP client. */
public class BrevoEmailSender implements EmailSender {

    private static final Logger log = LoggerFactory.getLogger(BrevoEmailSender.class);
    private static final URI ENDPOINT = URI.create("https://api.brevo.com/v3/smtp/email");
    private static final Duration TIMEOUT = Duration.ofSeconds(10);

    private final HttpClient http = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();
    private final ObjectMapper objectMapper;
    private final String apiKey;
    private final String fromEmail;
    private final String fromName;

    public BrevoEmailSender(ObjectMapper objectMapper, String apiKey, String fromEmail, String fromName) {
        this.objectMapper = objectMapper;
        this.apiKey = apiKey;
        this.fromEmail = fromEmail;
        this.fromName = fromName;
    }

    @Override
    public void send(EmailMessage message) {
        HttpRequest request;
        try {
            request = HttpRequest.newBuilder(ENDPOINT)
                    .timeout(TIMEOUT)
                    .header("api-key", apiKey)
                    .header("Content-Type", "application/json")
                    .header("Accept", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body(message)))
                    .build();
        } catch (JsonProcessingException | IllegalArgumentException ex) {
            log.error("Could not build the email request: {}", ex.getClass().getSimpleName());
            return;
        }
        // Not awaited, so a slow or missing account answers in the same time
        http.sendAsync(request, HttpResponse.BodyHandlers.ofString()).whenComplete((response, failure) -> {
            if (failure != null) {
                log.error("Brevo request failed: {}", failure.toString());
            } else if (response.statusCode() >= 300) {
                log.error("Brevo refused the email: HTTP {} {}", response.statusCode(), response.body());
            }
        });
    }

    String body(EmailMessage message) throws JsonProcessingException {
        return objectMapper.writeValueAsString(Map.of(
                "sender", Map.of("email", fromEmail, "name", fromName),
                "to", List.of(Map.of("email", message.to())),
                "subject", message.subject(),
                "htmlContent", message.html(),
                "textContent", message.text()));
    }
}
