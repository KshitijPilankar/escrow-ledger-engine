package com.example.escrow.domain;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmail(String email);

    boolean existsByEmail(String email);

    /** One statement, so two requests at once cannot both choose. Returns 0 if the choice was already made. */
    @Modifying(clearAutomatically = true)
    @Query("update User u set u.role = :role, u.needsRoleSelection = false where u.id = :id and u.needsRoleSelection = true")
    int chooseRole(@Param("id") Long id, @Param("role") UserRole role);
}
