package com.wakacm.sharing;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "trip_shares")
@Getter
@Setter
public class TripShare extends BaseEntity {
    private Long tripId;
    private String tokenHash;
    private Instant expiresAt;
    private Instant revokedAt;
}
