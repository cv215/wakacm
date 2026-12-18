package com.wakacm.report;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface ReportPhotoRepository extends JpaRepository<ReportPhoto, Long> {
    List<ReportPhoto> findByReportId(Long reportId);

    long countByReportId(Long reportId);

    @Query("select p from ReportPhoto p where p.reportId in (select r.id from Report r where r.userId = :userId)")
    List<ReportPhoto> findByAuthor(Long userId);
}
