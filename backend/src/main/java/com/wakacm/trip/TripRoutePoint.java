package com.wakacm.trip;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "trip_route_points")
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class TripRoutePoint extends BaseEntity {
    private Long tripId;
    private String pointType;
    private double latitude;
    private double longitude;
}
