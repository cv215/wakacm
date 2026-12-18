package com.wakacm.trip;

import com.wakacm.common.BaseEntity;
import com.wakacm.routing.TransportMode;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "trips")
@Getter
@Setter
public class Trip extends BaseEntity {
    private Long userId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private TransportMode mode;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private TripStatus status;

    private String originLabel;
    private String destinationLabel;
    private double destinationLatitude;
    private double destinationLongitude;

    /** Distance réellement parcourue, mesurée par l'appareil (m). */
    @Column(name = "distance_m")
    private int distanceM;
    private Instant startedAt;
    private Instant endedAt;
    private int rerouteCount;

    /** Dernière position : renseignée uniquement pendant un partage actif, effacée à la fin du trajet. */
    private Double lastLatitude;
    private Double lastLongitude;
    private Instant lastPositionAt;
    @Column(name = "remaining_m")
    private Integer remainingM;
    @Column(name = "remaining_s")
    private Integer remainingS;
}
