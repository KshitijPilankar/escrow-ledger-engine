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
@Table(name = "contracts")
public class Contract {

    /** 30 days. Much larger values overflow the review deadline, and nothing could ever be submitted. */
    public static final int MAX_REVIEW_WINDOW_HOURS = 720;
    public static final String MAX_REVIEW_WINDOW_MESSAGE = "The review window must be at most 720 hours";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "client_id", nullable = false)
    private User client;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "freelancer_id", nullable = false)
    private User freelancer;

    @Column(nullable = false, length = 160)
    private String title;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "ENUM('DRAFT','ACTIVE','COMPLETED','CANCELLED')")
    private ContractStatus status = ContractStatus.DRAFT;

    @Column(name = "review_window_hours", nullable = false)
    private int reviewWindowHours = 72;

    @Version
    @Column(nullable = false)
    private int version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    protected Contract() {
    }

    public Contract(User client, User freelancer, String title, int reviewWindowHours) {
        this.client = client;
        this.freelancer = freelancer;
        this.title = title;
        this.status = ContractStatus.DRAFT;
        this.reviewWindowHours = reviewWindowHours;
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

    public User getClient() {
        return client;
    }

    public User getFreelancer() {
        return freelancer;
    }

    public String getTitle() {
        return title;
    }

    public ContractStatus getStatus() {
        return status;
    }

    public void setStatus(ContractStatus status) {
        this.status = status;
    }

    public int getReviewWindowHours() {
        return reviewWindowHours;
    }

    public int getVersion() {
        return version;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
