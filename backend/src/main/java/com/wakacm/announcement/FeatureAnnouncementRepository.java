package com.wakacm.announcement;

import com.wakacm.featuremanagement.FeatureCode;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface FeatureAnnouncementRepository extends JpaRepository<FeatureAnnouncement, Long> {
    Optional<FeatureAnnouncement> findByFeatureCode(FeatureCode code);

    List<FeatureAnnouncement> findByReadyTrueAndPublishedAtIsNull();

    List<FeatureAnnouncement> findByPublishedAtAfterOrderByPublishedAtAsc(Instant since);

    List<FeatureAnnouncement> findAllByOrderByIdAsc();
}
