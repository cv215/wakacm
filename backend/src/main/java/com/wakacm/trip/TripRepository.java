package com.wakacm.trip;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface TripRepository extends JpaRepository<Trip, Long> {
    interface NamedCount {
        String getName();

        long getTotal();
    }

    Optional<Trip> findByIdAndUserId(Long id, Long userId);

    List<Trip> findByUserIdAndStatus(Long userId, TripStatus status);

    Page<Trip> findByUserIdAndStatusNotOrderByIdDesc(Long userId, TripStatus status, Pageable pageable);

    long countByStatus(TripStatus status);

    long countByStartedAtAfter(Instant since);

    @Modifying
    @Query("delete from Trip t where t.userId = :userId and t.status <> com.wakacm.trip.TripStatus.IN_PROGRESS")
    void deleteHistory(Long userId);

    @Modifying
    @Query("""
            delete from Trip t where t.userId = :userId and t.startedAt < :limit
              and t.status <> com.wakacm.trip.TripStatus.IN_PROGRESS""")
    void deleteHistoryBefore(Long userId, Instant limit);

    List<Trip> findByStatusAndStartedAtBefore(TripStatus status, Instant limit);

    @Query(nativeQuery = true, value = """
            SELECT to_char(started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS name, COUNT(*) AS total FROM trips
            WHERE started_at >= :since GROUP BY 1 ORDER BY 1""")
    List<NamedCount> countPerDay(Instant since);

    @Query(nativeQuery = true, value = """
            SELECT mode AS name, COUNT(*) AS total FROM trips
            WHERE started_at >= :since GROUP BY mode ORDER BY total DESC""")
    List<NamedCount> countPerMode(Instant since);

    /** Ville la plus proche de chaque destination, dans un rayon de 25 km. */
    @Query(nativeQuery = true, value = """
            SELECT c.name AS name, COUNT(*) AS total FROM trips t
            JOIN cities c ON c.id = (
              SELECT c2.id FROM cities c2
              WHERE ST_DistanceSphere(ST_MakePoint(c2.longitude, c2.latitude),
                                      ST_MakePoint(t.destination_longitude, t.destination_latitude)) < 25000
              ORDER BY ST_DistanceSphere(ST_MakePoint(c2.longitude, c2.latitude),
                                         ST_MakePoint(t.destination_longitude, t.destination_latitude)) LIMIT 1)
            WHERE t.started_at >= :since GROUP BY c.id, c.name ORDER BY total DESC LIMIT 8""")
    List<NamedCount> countPerCity(Instant since);
}
