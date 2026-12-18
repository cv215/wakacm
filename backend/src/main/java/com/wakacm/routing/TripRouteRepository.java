package com.wakacm.routing;

import java.time.Instant;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface TripRouteRepository extends JpaRepository<TripRoute, Long> {
    Optional<TripRoute> findByIdAndUserId(Long id, Long userId);

    Optional<TripRoute> findFirstByTripIdOrderByIdDesc(Long tripId);

    @Modifying
    @Query("delete from TripRoute r where r.tripId is null and r.createdAt < :limit")
    void deleteUnusedBefore(Instant limit);
}
