package com.wakacm.landmark;

import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

public interface LandmarkRepository extends JpaRepository<Landmark, Long>, JpaSpecificationExecutor<Landmark> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Landmark> findByAddressKey(String addressKey);

    long countByStatus(ContributionStatus status);

    long countByCreatedByIsNotNull();

    Page<Landmark> findByStatusOrderByIdDesc(ContributionStatus status, Pageable pageable);

    List<Landmark> findByCreatedByOrderByIdDesc(Long userId);

    List<Landmark> findByCreatedByAndPhotoFileIsNotNull(Long userId);

    /** La collation utf8mb4_0900_ai_ci ignore les accents et la casse. */
    @Query("""
            select distinct l from Landmark l left join l.localNames n
            where l.status = com.wakacm.landmark.ContributionStatus.APPROVED
              and (l.name like concat('%', :text, '%') escape '!' or n like concat('%', :text, '%') escape '!')""")
    List<Landmark> search(String text, Pageable pageable);

    @Query(nativeQuery = true, value = """
            SELECT l.* FROM landmarks l
            WHERE l.status = 'APPROVED'
              AND MBRContains(ST_SRID(LineString(Point(:west, :south), Point(:east, :north)), 4326), l.location)
            LIMIT 500""")
    List<Landmark> findApprovedInBox(double south, double west, double north, double east);

    /**
     * Lieux proposés ou publiés dans un rectangle ; un lieu refusé libère son point. Lecture verrouillante : elle voit
     * les enregistrements que d'autres viennent de terminer, même au milieu d'une transaction.
     */
    @Query(nativeQuery = true, value = """
            SELECT l.* FROM landmarks l
            WHERE l.status IN ('PENDING', 'APPROVED')
              AND MBRContains(ST_SRID(LineString(Point(:west, :south), Point(:east, :north)), 4326), l.location)
            FOR UPDATE""")
    List<Landmark> findActiveInBox(double south, double west, double north, double east);
}
