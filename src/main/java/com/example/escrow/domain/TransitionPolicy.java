package com.example.escrow.domain;

import com.example.escrow.web.ApiException;

import java.util.EnumMap;
import java.util.EnumSet;
import java.util.Map;
import java.util.Set;

/**
 * Defines valid state transitions for contracts and milestones.
 */
public final class TransitionPolicy {

    private static final Map<ContractStatus, Set<ContractStatus>> CONTRACT_TRANSITIONS =
            new EnumMap<>(ContractStatus.class);

    private static final Map<MilestoneStatus, Set<MilestoneStatus>> MILESTONE_TRANSITIONS =
            new EnumMap<>(MilestoneStatus.class);

    private static final Set<MilestoneStatus> TERMINAL_MILESTONE_STATUSES = EnumSet.of(
            MilestoneStatus.RELEASED,
            MilestoneStatus.REFUNDED,
            MilestoneStatus.CANCELLED
    );

    static {
        CONTRACT_TRANSITIONS.put(ContractStatus.DRAFT, EnumSet.of(ContractStatus.ACTIVE, ContractStatus.CANCELLED));
        CONTRACT_TRANSITIONS.put(ContractStatus.ACTIVE, EnumSet.of(ContractStatus.COMPLETED, ContractStatus.CANCELLED));
        CONTRACT_TRANSITIONS.put(ContractStatus.COMPLETED, EnumSet.noneOf(ContractStatus.class));
        CONTRACT_TRANSITIONS.put(ContractStatus.CANCELLED, EnumSet.noneOf(ContractStatus.class));

        MILESTONE_TRANSITIONS.put(MilestoneStatus.PENDING_FUNDING, EnumSet.of(
                MilestoneStatus.FUNDED,
                MilestoneStatus.CANCELLED));
        MILESTONE_TRANSITIONS.put(MilestoneStatus.FUNDED, EnumSet.of(
                MilestoneStatus.SUBMITTED,
                MilestoneStatus.REFUNDED,
                MilestoneStatus.DISPUTED));
        MILESTONE_TRANSITIONS.put(MilestoneStatus.SUBMITTED, EnumSet.of(
                MilestoneStatus.FUNDED,
                MilestoneStatus.RELEASED,
                MilestoneStatus.DISPUTED));
        MILESTONE_TRANSITIONS.put(MilestoneStatus.DISPUTED, EnumSet.of(
                MilestoneStatus.RELEASED,
                MilestoneStatus.REFUNDED));
        MILESTONE_TRANSITIONS.put(MilestoneStatus.RELEASED, EnumSet.noneOf(MilestoneStatus.class));
        MILESTONE_TRANSITIONS.put(MilestoneStatus.REFUNDED, EnumSet.noneOf(MilestoneStatus.class));
        MILESTONE_TRANSITIONS.put(MilestoneStatus.CANCELLED, EnumSet.noneOf(MilestoneStatus.class));
    }

    private TransitionPolicy() {
    }

    public static boolean canTransition(ContractStatus from, ContractStatus to) {
        return CONTRACT_TRANSITIONS.getOrDefault(from, EnumSet.noneOf(ContractStatus.class)).contains(to);
    }

    public static void requireTransition(ContractStatus from, ContractStatus to) {
        if (!canTransition(from, to)) {
            throw ApiException.conflict(
                    "INVALID_TRANSITION",
                    "Contract cannot transition from " + from + " to " + to);
        }
    }

    public static boolean canTransition(MilestoneStatus from, MilestoneStatus to) {
        return MILESTONE_TRANSITIONS.getOrDefault(from, EnumSet.noneOf(MilestoneStatus.class)).contains(to);
    }

    public static void requireTransition(MilestoneStatus from, MilestoneStatus to) {
        if (!canTransition(from, to)) {
            throw ApiException.conflict(
                    "INVALID_TRANSITION",
                    "Milestone cannot transition from " + from + " to " + to);
        }
    }

    public static boolean isTerminal(MilestoneStatus status) {
        return TERMINAL_MILESTONE_STATUSES.contains(status);
    }
}
