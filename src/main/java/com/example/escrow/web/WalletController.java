package com.example.escrow.web;

import com.example.escrow.ledger.WalletEntryRow;
import com.example.escrow.security.SessionConstants;
import com.example.escrow.service.EscrowService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/wallet")
public class WalletController {

    private final EscrowService escrowService;

    public WalletController(EscrowService escrowService) {
        this.escrowService = escrowService;
    }

    @GetMapping
    public ResponseEntity<EscrowService.WalletSummary> getWallet(HttpServletRequest request) {
        return ResponseEntity.ok(escrowService.getWallet(currentUserId(request)));
    }

    @GetMapping("/entries")
    public ResponseEntity<List<WalletEntryRow>> getWalletEntries(HttpServletRequest request) {
        return ResponseEntity.ok(escrowService.getWalletEntries(currentUserId(request)));
    }

    private long currentUserId(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        return (Long) session.getAttribute(SessionConstants.USER_ID);
    }
}
