package com.example.escrow.web;

import com.example.escrow.domain.UserRole;
import com.example.escrow.ledger.AccountRow;
import com.example.escrow.ledger.InspectorDao;
import com.example.escrow.security.SessionConstants;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/inspector")
public class InspectorController {

    private final InspectorDao inspectorDao;

    public InspectorController(InspectorDao inspectorDao) {
        this.inspectorDao = inspectorDao;
    }

    @GetMapping("/ledger")
    public ResponseEntity<List<InspectorDao.LedgerViewRow>> ledger(HttpServletRequest request) {
        Actor actor = currentActor(request);
        if (actor.role() == UserRole.ADMIN) {
            return ResponseEntity.ok(inspectorDao.findAllLedger());
        }
        if (actor.role() == UserRole.CLIENT || actor.role() == UserRole.FREELANCER) {
            return ResponseEntity.ok(inspectorDao.findPartyLedger(actor.userId()));
        }
        throw ApiException.forbidden("FORBIDDEN", "Inspector ledger access denied");
    }

    @GetMapping("/audit")
    public ResponseEntity<List<InspectorDao.AuditViewRow>> audit(HttpServletRequest request) {
        Actor actor = currentActor(request);
        if (actor.role() == UserRole.ADMIN) {
            return ResponseEntity.ok(inspectorDao.findAllAudit());
        }
        if (actor.role() == UserRole.CLIENT || actor.role() == UserRole.FREELANCER) {
            return ResponseEntity.ok(inspectorDao.findPartyAudit(actor.userId()));
        }
        throw ApiException.forbidden("FORBIDDEN", "Inspector audit access denied");
    }

    @GetMapping("/accounts")
    public ResponseEntity<List<AccountRow>> accounts(HttpServletRequest request) {
        Actor actor = currentActor(request);
        if (actor.role() == UserRole.ADMIN) {
            return ResponseEntity.ok(inspectorDao.findAllAccounts());
        }
        if (actor.role() == UserRole.CLIENT || actor.role() == UserRole.FREELANCER) {
            return ResponseEntity.ok(inspectorDao.findPartyAccounts(actor.userId()));
        }
        throw ApiException.forbidden("FORBIDDEN", "Inspector accounts access denied");
    }

    @GetMapping("/health")
    public ResponseEntity<InspectorDao.HealthStatus> health(HttpServletRequest request) {
        Actor actor = currentActor(request);
        if (actor.role() != UserRole.ADMIN) {
            throw ApiException.forbidden("FORBIDDEN", "Only ADMIN can view ledger health");
        }
        return ResponseEntity.ok(inspectorDao.checkHealth());
    }

    private record Actor(long userId, UserRole role) {
    }

    private Actor currentActor(HttpServletRequest request) {
        HttpSession session = request.getSession(false);
        if (session == null || session.getAttribute(SessionConstants.USER_ID) == null) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication required");
        }
        long userId = (Long) session.getAttribute(SessionConstants.USER_ID);
        UserRole role = UserRole.valueOf((String) session.getAttribute(SessionConstants.USER_ROLE));
        return new Actor(userId, role);
    }
}
