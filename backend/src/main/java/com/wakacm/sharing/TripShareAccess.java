package com.wakacm.sharing;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/** Compteur de consultations, sans donnée sur le visiteur. */
@Entity
@Table(name = "trip_share_access")
@Getter
@Setter
public class TripShareAccess {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long shareId;
    private int accessCount;
    private Instant lastAccessAt;
}
