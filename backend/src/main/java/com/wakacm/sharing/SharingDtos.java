package com.wakacm.sharing;

import com.wakacm.common.GeoPoint;
import com.wakacm.routing.TransportMode;
import com.wakacm.trip.TripStatus;
import java.time.Instant;

public final class SharingDtos {
    private SharingDtos() {}

    /** Le jeton n'est communiqué qu'une fois, à la création. */
    public record ShareCreated(String token, Instant expiresAt) {}

    /** Aucune information personnelle : ni nom, ni contact, ni identifiant interne, ni point de départ nommé. */
    public record SharedTrip(String destination, GeoPoint destinationPoint, TransportMode mode, TripStatus status,
                             String shape, GeoPoint position, Instant positionAt, Integer remainingM,
                             Integer remainingS, int totalM, Instant expiresAt) {}
}
