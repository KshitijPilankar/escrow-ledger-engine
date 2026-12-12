package com.example.escrow.aop;

import com.example.escrow.ledger.AuditDao;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Inner AOP aspect (order 200 > @EnableTransactionManagement order 100 > DeadlockRetryAspect HIGHEST_PRECEDENCE)
 * so audit rows are written inside the same database transaction and commit or roll back atomically.
 */
@Aspect
@Component
@Order(200)
public class AuditAspect {

    private final AuditDao auditDao;

    public AuditAspect(AuditDao auditDao) {
        this.auditDao = auditDao;
    }

    @Around("@annotation(audited)")
    public Object writeAuditLog(ProceedingJoinPoint pjp, Audited audited) throws Throwable {
        AuditContext.clear();
        try {
            Object result = pjp.proceed();
            AuditContext.Entry entry = AuditContext.consume();
            if (entry != null) {
                auditDao.insert(
                        entry.actorId(),
                        audited.action(),
                        audited.entityType(),
                        entry.entityId(),
                        entry.fromStatus(),
                        entry.toStatus());
            }
            return result;
        } finally {
            AuditContext.clear();
        }
    }
}
