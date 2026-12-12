package com.example.escrow.aop;

import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.reflect.MethodSignature;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.dao.PessimisticLockingFailureException;
import org.springframework.stereotype.Component;

import java.sql.SQLException;

/**
 * Outer AOP aspect that retries transactional methods on MySQL deadlocks/lock-wait timeouts.
 * Ordered with HIGHEST_PRECEDENCE so it wraps @Transactional (which defaults to LOWEST_PRECEDENCE).
 */
@Aspect
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class DeadlockRetryAspect {

    private static final Logger log = LoggerFactory.getLogger(DeadlockRetryAspect.class);

    @Around("@annotation(com.example.escrow.aop.RetryOnDeadlock)")
    public Object retryOnDeadlock(ProceedingJoinPoint pjp) throws Throwable {
        RetryOnDeadlock annotation = ((MethodSignature) pjp.getSignature())
                .getMethod()
                .getAnnotation(RetryOnDeadlock.class);
        int maxAttempts = annotation != null ? Math.max(1, annotation.maxAttempts()) : 3;
        for (int attempt = 1; ; attempt++) {
            try {
                return pjp.proceed();
            } catch (Throwable ex) {
                if (attempt >= maxAttempts || !isDeadlockOrLockTimeout(ex)) {
                    throw ex;
                }
                log.warn("Deadlock/lock contention on {} (attempt {}/{}), retrying",
                        pjp.getSignature().toShortString(), attempt, maxAttempts);
                try {
                    Thread.sleep(15L * attempt);
                } catch (InterruptedException ie) {
                    Thread.currentThread().interrupt();
                    throw ex;
                }
            }
        }
    }

    private boolean isDeadlockOrLockTimeout(Throwable ex) {
        Throwable current = ex;
        while (current != null) {
            if (current instanceof PessimisticLockingFailureException) {
                return true;
            }
            if (current instanceof SQLException sqlEx) {
                int errorCode = sqlEx.getErrorCode();
                String sqlState = sqlEx.getSQLState();
                if (errorCode == 1213 || errorCode == 1205 || "40001".equals(sqlState)) {
                    return true;
                }
            }
            current = current.getCause();
        }
        return false;
    }
}
