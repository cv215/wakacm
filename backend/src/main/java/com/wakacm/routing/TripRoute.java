package com.wakacm.routing;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

/** Itinéraire calculé. Sans trajet associé, il est supprimé au bout de 24 heures. */
@Entity
@Table(name = "trip_routes")
@Getter
@Setter
public class TripRoute extends BaseEntity {
    private Long userId;
    private Long tripId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private TransportMode mode;

    private String originLabel;
    private String destinationLabel;
    @Column(name = "distance_m")
    private int distanceM;
    @Column(name = "duration_s")
    private int durationS;

    @Column(columnDefinition = "MEDIUMTEXT")
    private String shape;

    /** RouteDto sérialisé en JSON. */
    @Column(columnDefinition = "MEDIUMTEXT")
    private String payload;
}
