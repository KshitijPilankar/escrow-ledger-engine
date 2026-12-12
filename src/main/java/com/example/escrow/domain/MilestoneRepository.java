package com.example.escrow.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface MilestoneRepository extends JpaRepository<Milestone, Long> {

    List<Milestone> findByContractIdOrderBySeqAsc(Long contractId);

    @Query("SELECT COALESCE(MAX(m.seq), 0) FROM Milestone m WHERE m.contract.id = :contractId")
    int findMaxSeqByContractId(@Param("contractId") Long contractId);
}
