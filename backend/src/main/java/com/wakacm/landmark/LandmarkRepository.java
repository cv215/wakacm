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

    /** Photos envoyées par les utilisateurs et pas encore vérifiées, les plus récentes d'abord. */
    Page<Landmark> findByPhotoFileIsNotNullAndPhotoCheckedFalseOrderByIdDesc(Pageable pageable);

    long countByPhotoFileIsNotNullAndPhotoCheckedFalse();

    /**
     * wk_plain (minuscules, sans accents) : « ebanda » retrouve « Ébanda ». Les lieux publiés, plus ceux que la
     * personne a proposés et qui attendent encore la validation : son auteur doit pouvoir y aller tout de suite.
     */
    @Query("""
            select distinct l from Landmark l left join l.localNames n
            where (l.status = com.wakacm.landmark.ContributionStatus.APPROVED
                   or l.status = com.wakacm.landmark.ContributionStatus.PENDING and l.createdBy = :userId)
              and (wk_plain(l.name) like concat('%', wk_plain(:text), '%') escape '!' or wk_plain(n) like concat('%', wk_plain(:text), '%') escape '!')""")
    List<Landmark> search(String text, Long userId, Pageable pageable);

    @Query(nativeQuery = true, value = """
            SELECT l.* FROM landmarks l
            WHERE l.status = 'APPROVED'
              AND l.location && ST_MakeEnvelope(:west, :south, :east, :north, 4326)
            LIMIT 500""")
    List<Landmark> findApprovedInBox(double south, double west, double north, double east);

    /** Lieux publiés d'une catégorie dans un cercle, du plus proche au plus loin (index GiST puis ST_DWithin). */
    @Query(nativeQuery = true, value = """
            SELECT l.* FROM landmarks l JOIN landmark_categories c ON c.id = l.category_id
            WHERE l.status = 'APPROVED' AND c.code = :category
              AND l.location && ST_MakeEnvelope(:west, :south, :east, :north, 4326)
              AND ST_DWithin(l.location::geography, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography, :radius)
            ORDER BY l.location <-> ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)
            LIMIT 100""")
    List<Landmark> findApprovedNear(String category, double lat, double lon, double radius, double south,
                                    double west, double north, double east);

    /**
     * Lieux proposés ou publiés dans un rectangle ; un lieu refusé libère son point. Lecture verrouillante : elle voit
     * les enregistrements que d'autres viennent de terminer, même au milieu d'une transaction.
     */
    @Query(nativeQuery = true, value = """
            SELECT l.* FROM landmarks l
            WHERE l.status IN ('PENDING', 'APPROVED', 'TO_FIX')
              AND l.location && ST_MakeEnvelope(:west, :south, :east, :north, 4326)
            FOR UPDATE""")
    List<Landmark> findActiveInBox(double south, double west, double north, double east);
}
