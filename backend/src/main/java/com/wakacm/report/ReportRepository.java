package com.wakacm.report;

import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ReportRepository extends JpaRepository<Report, Long> {
    Page<Report> findByUserIdOrderByIdDesc(Long userId, Pageable pageable);

    Page<Report> findByStatusOrderByIdDesc(ReportStatus status, Pageable pageable);

    long countByStatus(ReportStatus status);

    @Query(nativeQuery = true, value = """
            SELECT r.* FROM reports r
            WHERE r.status = 'VALIDATED' AND r.expires_at > :now
              AND MBRContains(ST_SRID(LineString(Point(:west, :south), Point(:east, :north)), 4326), r.location)
            ORDER BY r.validated_at DESC LIMIT 300""")
    List<Report> findActiveInBox(double south, double west, double north, double east, Instant now);
}
