package com.wakacm.trip;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;

@Entity
@Table(name = "trip_events")
@Getter
@NoArgsConstructor
@AllArgsConstructor
public class TripEvent extends BaseEntity {
    private Long tripId;
    private String eventType;
}
