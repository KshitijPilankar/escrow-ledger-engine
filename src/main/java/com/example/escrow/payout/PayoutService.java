package com.example.escrow.payout;

import com.example.escrow.aop.AuditContext;
import com.example.escrow.aop.Audited;
import com.example.escrow.aop.RetryOnDeadlock;
import com.example.escrow.idempotency.IdempotencyStore;
import com.example.escrow.ledger.AccountDao;
import com.example.escrow.ledger.AccountRow;
import com.example.escrow.ledger.LedgerPoster;
import com.example.escrow.ledger.LedgerTransactionType;
import com.example.escrow.payment.RazorpayProperties;
import com.example.escrow.settings.SettingsDao;
import com.example.escrow.settings.UserSettings;
import com.example.escrow.web.ApiException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Wallet withdrawals. No bank is called: with simulated or Razorpay test funding the payout completes
 * as soon as the ledger records it. With live keys it is refused, because no money would be sent.
 */
@Service
public class PayoutService {

    /** {@code summary} is safe to show: a UPI id, or the last four digits and the IFSC. */
    public record Destination(String method, String summary) {
    }

    public record Wallet(long balancePaise, long thresholdPaise, Destination destination, List<Payout> payouts) {
    }

    private final IdempotencyStore idempotencyStore;
    private final AccountDao accountDao;
    private final LedgerPoster ledgerPoster;
    private final SettingsDao settingsDao;
    private final PayoutDao payoutDao;
    private final RazorpayProperties razorpay;
    private final ObjectMapper objectMapper;

    public PayoutService(IdempotencyStore idempotencyStore, AccountDao accountDao, LedgerPoster ledgerPoster,
                         SettingsDao settingsDao, PayoutDao payoutDao, RazorpayProperties razorpay,
                         ObjectMapper objectMapper) {
        this.idempotencyStore = idempotencyStore;
        this.accountDao = accountDao;
        this.ledgerPoster = ledgerPoster;
        this.settingsDao = settingsDao;
        this.payoutDao = payoutDao;
        this.razorpay = razorpay;
        this.objectMapper = objectMapper;
    }

    @Transactional(readOnly = true)
    public Wallet wallet(long userId) {
        AccountRow wallet = accountDao.findWalletByUserId(userId);
        UserSettings settings = settingsDao.find(userId);
        return new Wallet(wallet.balancePaise(), settings.payoutThresholdPaise(), destinationOf(settings),
                payoutDao.findByUser(userId));
    }

    @RetryOnDeadlock
    @Transactional(isolation = Isolation.READ_COMMITTED)
    @Audited(action = "WITHDRAW", entityType = "PAYOUT")
    public IdempotencyStore.IdempotentResponse withdraw(long userId, long amountPaise, String idemKey,
                                                        byte[] requestHash) {
        // 1. Insert the idempotency key before locking business rows
        idempotencyStore.insertKey(userId, idemKey, requestHash);
        if (razorpay.enabled() && razorpay.mode() == RazorpayProperties.Mode.LIVE) {
            throw ApiException.conflict("PAYOUTS_UNAVAILABLE", "Withdrawals are not available with live payments yet");
        }

        // 2. Lock the wallet and the settlement account, then read the balance under that lock
        AccountRow wallet = accountDao.findWalletByUserId(userId);
        AccountRow settlement = accountDao.findSettlementAccount();
        long balance = accountDao.lockByIdsAscending(wallet.id(), settlement.id()).get(wallet.id()).balancePaise();

        UserSettings settings = settingsDao.find(userId);
        Destination destination = destinationOf(settings);
        if (destination == null) {
            throw ApiException.conflict("PAYOUT_METHOD_MISSING", "Save a UPI ID or bank account in Settings first");
        }
        if (amountPaise <= 0) {
            throw ApiException.unprocessable("VALIDATION_ERROR", "Enter an amount above zero");
        }
        if (amountPaise < settings.payoutThresholdPaise()) {
            throw ApiException.unprocessable("BELOW_THRESHOLD", "The smallest withdrawal is ₹"
                    + rupees(settings.payoutThresholdPaise()));
        }
        if (amountPaise > balance) {
            throw ApiException.conflict("INSUFFICIENT_BALANCE", "Your wallet holds ₹" + rupees(balance));
        }

        // 3. Dr wallet, Cr payout settlement, and the request that explains it
        long transactionId = ledgerPoster.post(LedgerTransactionType.PAYOUT, null, userId,
                wallet.id(), settlement.id(), amountPaise);
        String reference = "PAY-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12)
                .toUpperCase(Locale.ROOT);
        payoutDao.insertCompleted(userId, amountPaise, destination.method(), destination.summary(),
                transactionId, idemKey, reference);
        Payout payout = payoutDao.findByReference(reference);
        AuditContext.record(userId, payout.id(), null, payout.status());

        String body = toJson(payout);
        idempotencyStore.storeResponse(userId, idemKey, 200, body);
        return new IdempotencyStore.IdempotentResponse(200, body);
    }

    /** Null until the chosen method has everything a transfer needs. */
    private static Destination destinationOf(UserSettings s) {
        if ("UPI".equals(s.payoutMethod())) {
            return s.upiId() == null ? null : new Destination("UPI", s.upiId());
        }
        if (!s.hasBankAccount() || s.bankIfsc() == null || s.bankAccountHolder() == null) {
            return null;
        }
        return new Destination("BANK", "••••" + s.bankAccountLast4() + " · " + s.bankIfsc());
    }

    private static String rupees(long paise) {
        return paise % 100 == 0 ? String.valueOf(paise / 100) : String.format(Locale.ROOT, "%.2f", paise / 100.0);
    }

    private String toJson(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize response JSON", e);
        }
    }
}
