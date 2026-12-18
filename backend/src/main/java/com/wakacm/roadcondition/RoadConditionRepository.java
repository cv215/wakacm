package com.wakacm.roadcondition;

import com.wakacm.landmark.ContributionStatus;
import java.time.Instant;
import java.util.List;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface RoadConditionRepository extends JpaRepository<RoadCondition, Long> {
    Page<RoadCondition> findByStatusOrderByIdDesc(ContributionStatus status, Pageable pageable);

    long countByStatus(ContributionStatus status);

    @Query("""
            select r from RoadCondition r where r.status = com.wakacm.landmark.ContributionStatus.APPROVED
              and r.createdAt > :since and r.latitude between :south and :north
              and r.longitude between :west and :east""")
    List<RoadCondition> findApprovedInBox(double south, double west, double north, double east, Instant since);
}
