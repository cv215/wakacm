package com.wakacm.sharing;

import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface TripShareRepository extends JpaRepository<TripShare, Long> {
    Optional<TripShare> findByTokenHash(String tokenHash);

    @Query("""
            select count(s) > 0 from TripShare s where s.tripId = :tripId and s.revokedAt is null
              and s.expiresAt > :now""")
    boolean existsActive(Long tripId, Instant now);

    @Modifying
    @Query("update TripShare s set s.revokedAt = :now where s.tripId = :tripId and s.revokedAt is null")
    void revokeAll(Long tripId, Instant now);
}
