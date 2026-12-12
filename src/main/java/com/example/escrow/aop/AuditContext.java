package com.example.escrow.aop;

public final class AuditContext {

    public record Entry(Long actorId, long entityId, String fromStatus, String toStatus) {
    }

    private static final ThreadLocal<Entry> CURRENT = new ThreadLocal<>();

    private AuditContext() {
    }

    public static void record(Long actorId, long entityId, String fromStatus, String toStatus) {
        CURRENT.set(new Entry(actorId, entityId, fromStatus, toStatus));
    }

    public static Entry consume() {
        Entry entry = CURRENT.get();
        CURRENT.remove();
        return entry;
    }

    public static void clear() {
        CURRENT.remove();
    }
}
