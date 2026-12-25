package com.example.escrow.web;

import com.example.escrow.service.PaymentService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

/** Public: no session or CSRF token. The signature over the raw bytes is the authentication. */
@RestController
public class RazorpayWebhookController {

    public static final String PATH = "/api/webhooks/razorpay";

    private final PaymentService paymentService;

    public RazorpayWebhookController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PostMapping(PATH)
    public ResponseEntity<Void> receive(@RequestBody(required = false) byte[] body,
                                        @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature,
                                        @RequestHeader(value = "x-razorpay-event-id", required = false) String eventId) {
        paymentService.handleWebhook(body, signature, eventId);
        return ResponseEntity.ok().build();
    }
}
