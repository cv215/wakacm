package com.wakacm.business;

import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface BusinessReviewRepository extends JpaRepository<BusinessReview, Long> {
    @EntityGraph(attributePaths = "user")
    List<BusinessReview> findByBusinessIdOrderByIdDesc(Long businessId, Pageable pageable);

    Optional<BusinessReview> findByBusinessIdAndUserId(Long businessId, Long userId);

    long countByBusinessId(Long businessId);

    @Query("select avg(r.rating) from BusinessReview r where r.businessId = :businessId")
    Double averageRating(Long businessId);
}
