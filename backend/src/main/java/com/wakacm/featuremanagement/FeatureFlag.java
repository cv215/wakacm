package com.wakacm.featuremanagement;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToMany;
import jakarta.persistence.Table;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "feature_flags")
@Getter
public class FeatureFlag {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private FeatureCode code;

    @Setter
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private FeatureState state;

    @Setter
    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private FeatureDelivery delivery;

    @Setter
    @Column(name = "review_note")
    private String reviewNote;

    @Setter
    @Column(name = "reviewed_by")
    private String reviewedBy;

    @Setter
    @Column(name = "reviewed_at")
    private Instant reviewedAt;

    /** Une seule règle de diffusion par fonctionnalité (contrainte d'unicité en base). */
    @OneToMany(cascade = CascadeType.ALL)
    @JoinColumn(name = "feature_id", insertable = false, updatable = false)
    private List<FeatureRollout> rollouts = new ArrayList<>();

    @OneToMany(cascade = CascadeType.ALL)
    @JoinColumn(name = "feature_id", insertable = false, updatable = false)
    private List<FeatureConfiguration> configurations = new ArrayList<>();

    public FeatureRollout rollout() {
        return rollouts.get(0);
    }
}
