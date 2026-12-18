package com.wakacm.sharing;

import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface TripShareAccessRepository extends JpaRepository<TripShareAccess, Long> {
    @Modifying
    @Query("""
            update TripShareAccess a set a.accessCount = a.accessCount + 1, a.lastAccessAt = :now
            where a.shareId = :shareId""")
    void recordAccess(Long shareId, Instant now);
}
