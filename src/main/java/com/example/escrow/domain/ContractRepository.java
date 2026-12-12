package com.example.escrow.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ContractRepository extends JpaRepository<Contract, Long> {

    @Query("SELECT c FROM Contract c JOIN FETCH c.client JOIN FETCH c.freelancer WHERE c.id = :id")
    Optional<Contract> findWithPartiesById(@Param("id") Long id);

    @Query("SELECT c FROM Contract c JOIN FETCH c.client JOIN FETCH c.freelancer " +
            "WHERE c.client.id = :userId OR c.freelancer.id = :userId ORDER BY c.createdAt DESC")
    List<Contract> findAllByPartyIdOrderByCreatedAtDesc(@Param("userId") Long userId);

    @Query("SELECT c FROM Contract c JOIN FETCH c.client JOIN FETCH c.freelancer ORDER BY c.createdAt DESC")
    List<Contract> findAllWithPartiesOrderByCreatedAtDesc();
}
