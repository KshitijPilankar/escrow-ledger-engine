package com.example.escrow.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.time.Instant;

@Entity
@Table(name = "milestones")
public class Milestone {

    /** ₹1 crore. Keeps balances far from overflow and from amounts the browser cannot hold exactly. */
    public static final long MAX_AMOUNT_PAISE = 1_000_000_000L;
    public static final String MAX_AMOUNT_MESSAGE = "A milestone can be at most ₹1,00,00,000";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "contract_id", nullable = false)
    private Contract contract;

    @Column(nullable = false)
    private int seq;

    @Column(nullable = false, length = 160)
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(name = "amount_paise", nullable = false)
    private Long amountPaise;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "ENUM('PENDING_FUNDING','FUNDED','SUBMITTED','DISPUTED','RELEASED','REFUNDED','CANCELLED')")
    private MilestoneStatus status = MilestoneStatus.PENDING_FUNDING;

    @Column(name = "due_at", nullable = false)
    private Instant dueAt;

    @Column(name = "review_deadline")
    private Instant reviewDeadline;

    @Column(name = "revision_count", nullable = false)
    private int revisionCount = 0;

    @Version
    @Column(nullable = false)
    private int version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected Milestone() {
    }

    public Milestone(Contract contract, int seq, String title, String description, Long amountPaise, Instant dueAt) {
        this.contract = contract;
        this.seq = seq;
        this.title = title;
        this.description = description;
        this.amountPaise = amountPaise;
        this.status = MilestoneStatus.PENDING_FUNDING;
        this.dueAt = dueAt;
        this.revisionCount = 0;
    }

    @PrePersist
    void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
    }

    public Long getId() {
        return id;
    }

    public Contract getContract() {
        return contract;
    }

    public int getSeq() {
        return seq;
    }

    public String getTitle() {
        return title;
    }

    public String getDescription() {
        return description;
    }

    public Long getAmountPaise() {
        return amountPaise;
    }

    public MilestoneStatus getStatus() {
        return status;
    }

    public void setStatus(MilestoneStatus status) {
        this.status = status;
    }

    public Instant getDueAt() {
        return dueAt;
    }

    public void setDueAt(Instant dueAt) {
        this.dueAt = dueAt;
    }

    public Instant getReviewDeadline() {
        return reviewDeadline;
    }

    public void setReviewDeadline(Instant reviewDeadline) {
        this.reviewDeadline = reviewDeadline;
    }

    public int getRevisionCount() {
        return revisionCount;
    }

    public void setRevisionCount(int revisionCount) {
        this.revisionCount = revisionCount;
    }

    public int getVersion() {
        return version;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
