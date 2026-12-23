package com.wakacm.announcement;

import com.wakacm.featuremanagement.FeatureCode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Annonce d'une fonctionnalité : textes FR/EN, vidéo facultative, publiée quand la fonctionnalité devient active. */
@Entity
@Table(name = "feature_announcements")
@Getter
@Setter
public class FeatureAnnouncement {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private FeatureCode featureCode;

    private String titleFr;
    private String titleEn;
    private String benefitFr;
    private String benefitEn;
    @Column(name = "how_to_fr")
    private String howToFr;
    @Column(name = "how_to_en")
    private String howToEn;
    private String videoFile;
    private String videoType;
    private boolean ready;
    private Instant publishedAt;
    private Long updatedBy;
    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    String title(String language) {
        return "en".equals(language) ? titleEn : titleFr;
    }

    String benefit(String language) {
        return "en".equals(language) ? benefitEn : benefitFr;
    }
}
