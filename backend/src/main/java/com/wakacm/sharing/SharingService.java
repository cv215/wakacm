package com.wakacm.sharing;

import com.wakacm.common.GeoPoint;
import com.wakacm.common.Tokens;
import com.wakacm.exception.BusinessException;
import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.FeatureService;
import com.wakacm.notification.NotificationService;
import com.wakacm.notification.NotificationType;
import com.wakacm.routing.TripRoute;
import com.wakacm.routing.TripRouteRepository;
import com.wakacm.trip.Trip;
import com.wakacm.trip.TripRepository;
import com.wakacm.trip.TripService;
import com.wakacm.trip.TripStatus;
import java.time.Duration;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class SharingService {
    private final TripShareRepository shares;
    private final TripShareAccessRepository accesses;
    private final TripService tripService;
    private final TripRepository trips;
    private final TripRouteRepository routes;
    private final FeatureService features;
    private final NotificationService notifications;

    @Transactional
    public SharingDtos.ShareCreated share(Long userId, Long tripId) {
        Trip trip = tripService.load(userId, tripId);
        if (trip.getStatus() != TripStatus.IN_PROGRESS) {
            throw BusinessException.conflict("TRIP_ENDED");
        }
        Instant now = Instant.now();
        shares.revokeAll(tripId, now);
        String token = Tokens.generate();
        TripShare share = new TripShare();
        share.setTripId(tripId);
        share.setTokenHash(Tokens.hash(token));
        share.setExpiresAt(now.plus(Duration.ofHours(features.config(FeatureCode.TRIP_SHARING, "durationHours"))));
        shares.save(share);
        TripShareAccess access = new TripShareAccess();
        access.setShareId(share.getId());
        accesses.save(access);
        tripService.addEvent(trip, "SHARED");
        notifications.notify(userId, NotificationType.TRIP_SHARED, trip.getDestinationLabel(), null);
        return new SharingDtos.ShareCreated(token, share.getExpiresAt());
    }

    @Transactional
    public void revoke(Long userId, Long tripId) {
        Trip trip = tripService.load(userId, tripId);
        shares.revokeAll(tripId, Instant.now());
        trip.setLastLatitude(null);
        trip.setLastLongitude(null);
        trip.setLastPositionAt(null);
        trips.save(trip);
    }

    @Transactional
    public SharingDtos.SharedTrip view(String token) {
        Instant now = Instant.now();
        TripShare share = shares.findByTokenHash(Tokens.hash(token))
                .filter(s -> s.getRevokedAt() == null && s.getExpiresAt().isAfter(now))
                .orElseThrow(() -> BusinessException.notFound("SHARE_EXPIRED"));
        accesses.recordAccess(share.getId(), now);
        Trip trip = trips.findById(share.getTripId()).orElseThrow();
        TripRoute route = routes.findFirstByTripIdOrderByIdDesc(trip.getId()).orElseThrow();
        GeoPoint position = trip.getLastLatitude() == null ? null
                : new GeoPoint(trip.getLastLatitude(), trip.getLastLongitude());
        return new SharingDtos.SharedTrip(trip.getDestinationLabel(),
                new GeoPoint(trip.getDestinationLatitude(), trip.getDestinationLongitude()), trip.getMode(),
                trip.getStatus(), route.getShape(), position, trip.getLastPositionAt(), trip.getRemainingM(),
                trip.getRemainingS(), route.getDistanceM(), share.getExpiresAt());
    }
}
