package com.wakacm.proof;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

/** Position du moment et photo prise à l'instant, partagées par un lien à usage limité dans le temps. */
@Entity
@Table(name = "location_proofs")
@Getter
@Setter
public class LocationProof extends BaseEntity {
    private Long userId;
    private String tokenHash;
    private double latitude;
    private double longitude;
    @Column(name = "accuracy_m")
    private double accuracyM;
    /** Position simulée signalée par le téléphone (Android) ; inconnue (null) depuis un navigateur. */
    private Boolean mocked;
    private String address;
    private String photoFile;
    private int views;
    private Instant lastViewedAt;
    private Instant expiresAt;
    private Instant revokedAt;

    boolean active(Instant now) {
        return revokedAt == null && expiresAt.isAfter(now) && photoFile != null;
    }
}
