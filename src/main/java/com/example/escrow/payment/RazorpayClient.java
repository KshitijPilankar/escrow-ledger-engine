package com.example.escrow.payment;

import com.example.escrow.web.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;

/** The three Razorpay REST calls this app needs. Never call it inside a database transaction. */
@Component
public class RazorpayClient {

    public record Payment(String id, String orderId, long amountPaise, String currency, String status) {
        public static Payment from(JsonNode node) {
            return new Payment(
                    node.path("id").asText(""),
                    node.path("order_id").asText(""),
                    node.path("amount").asLong(-1),
                    node.path("currency").asText(""),
                    node.path("status").asText(""));
        }
    }

    private static final Logger log = LoggerFactory.getLogger(RazorpayClient.class);
    private static final Duration TIMEOUT = Duration.ofSeconds(10);

    private final RazorpayProperties properties;
    private final ObjectMapper objectMapper;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(TIMEOUT).build();

    public RazorpayClient(RazorpayProperties properties, ObjectMapper objectMapper) {
        this.properties = properties;
        this.objectMapper = objectMapper;
    }

    public String createOrder(long amountPaise, String receipt, Map<String, String> notes) {
        JsonNode order = send("POST", "/orders",
                Map.of("amount", amountPaise, "currency", "INR", "receipt", receipt, "notes", notes));
        String id = order.path("id").asText("");
        if (id.isEmpty()) {
            throw unavailable();
        }
        return id;
    }

    public Payment fetchPayment(String paymentId) {
        return Payment.from(send("GET", "/payments/" + safeId(paymentId), null));
    }

    public void refund(String paymentId, long amountPaise) {
        send("POST", "/payments/" + safeId(paymentId) + "/refund", Map.of("amount", amountPaise));
    }

    /** Ids go into the URL path, so nothing but Razorpay's own alphabet may pass. */
    private static String safeId(String id) {
        if (id == null || !id.matches("[A-Za-z0-9_]{1,64}")) {
            throw ApiException.unprocessable("INVALID_INPUT", "Invalid payment id");
        }
        return id;
    }

    private JsonNode send(String method, String path, Object body) {
        try {
            String credentials = Base64.getEncoder().encodeToString(
                    (properties.keyId() + ":" + properties.keySecret()).getBytes(StandardCharsets.UTF_8));
            HttpRequest request = HttpRequest.newBuilder(URI.create(properties.apiBaseUrl() + path))
                    .timeout(TIMEOUT)
                    .header("Authorization", "Basic " + credentials)
                    .header("Content-Type", "application/json")
                    .method(method, body == null
                            ? HttpRequest.BodyPublishers.noBody()
                            : HttpRequest.BodyPublishers.ofByteArray(objectMapper.writeValueAsBytes(body)))
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            JsonNode json = objectMapper.readTree(response.body());
            if (response.statusCode() / 100 != 2) {
                log.warn("Razorpay {} {} returned {}: {}", method, path, response.statusCode(),
                        json.path("error").path("description").asText(""));
                throw unavailable();
            }
            return json;
        } catch (IOException e) {
            log.warn("Razorpay {} {} failed: {}", method, path, e.toString());
            throw unavailable();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw unavailable();
        }
    }

    private static ApiException unavailable() {
        return new ApiException(HttpStatus.BAD_GATEWAY, "PAYMENT_GATEWAY_ERROR",
                "The payment gateway could not complete this request. Please try again.");
    }
}
