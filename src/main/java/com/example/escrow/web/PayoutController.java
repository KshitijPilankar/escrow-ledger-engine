package com.example.escrow.web;

import com.example.escrow.idempotency.IdempotencyStore;
import com.example.escrow.idempotency.IdempotentExecutor;
import com.example.escrow.payout.PayoutService;
import com.example.escrow.security.SessionConstants;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payouts")
public class PayoutController {

    public record WithdrawRequest(@NotNull(message = "amountPaise is required") Long amountPaise) {
    }

    private final PayoutService payoutService;
    private final IdempotentExecutor idempotentExecutor;

    public PayoutController(PayoutService payoutService, IdempotentExecutor idempotentExecutor) {
        this.payoutService = payoutService;
        this.idempotentExecutor = idempotentExecutor;
    }

    @GetMapping
    public PayoutService.Wallet wallet(HttpServletRequest request) {
        return payoutService.wallet(currentUserId(request));
    }

    @PostMapping("/withdraw")
    public ResponseEntity<String> withdraw(@Valid @RequestBody WithdrawRequest body,
                                           @RequestHeader(value = "Idempotency-Key", required = false) String idemKey,
                                           HttpServletRequest request) {
        long userId = currentUserId(request);
        String key = IdempotencyStore.requireValidKey(idemKey);
        byte[] hash = IdempotencyStore.sha256("WITHDRAW", userId, String.valueOf(body.amountPaise()));
        return idempotentExecutor.execute(userId, key, hash,
                () -> payoutService.withdraw(userId, body.amountPaise(), key, hash));
    }

    private long currentUserId(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        return (Long) session.getAttribute(SessionConstants.USER_ID);
    }
}
