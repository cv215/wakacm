package com.wakacm.trip;

import com.wakacm.common.GeoPoint;
import com.wakacm.common.PageResponse;
import com.wakacm.exception.BusinessException;
import com.wakacm.notification.NotificationService;
import com.wakacm.notification.NotificationType;
import com.wakacm.routing.RouteDtos;
import com.wakacm.routing.RoutingService;
import com.wakacm.routing.TripRoute;
import com.wakacm.routing.TripRouteRepository;
import com.wakacm.sharing.TripShareRepository;
import com.wakacm.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TripService {
    private final TripRepository trips;
    private final TripEventRepository events;
    private final TripRoutePointRepository points;
    private final TripRouteRepository routes;
    private final RoutingService routing;
    private final TripShareRepository shares;
    private final UserRepository users;
    private final NotificationService notifications;
    private final TripMapper mapper;

    /** Démarre un trajet. Un éventuel trajet resté ouvert est annulé : un seul trajet actif par utilisateur. */
    @Transactional
    public TripDtos.TripDto start(Long userId, Long routeId) {
        TripRoute route = routing.load(userId, routeId);
        trips.findByUserIdAndStatus(userId, TripStatus.IN_PROGRESS).forEach(t -> close(t, TripStatus.CANCELLED));
        RouteDtos.RouteDto dto = routing.read(route);
        Trip trip = new Trip();
        trip.setUserId(userId);
        trip.setMode(route.getMode());
        trip.setStatus(TripStatus.IN_PROGRESS);
        trip.setOriginLabel(route.getOriginLabel());
        trip.setDestinationLabel(route.getDestinationLabel());
        trip.setDestinationLatitude(dto.destination().point().lat());
        trip.setDestinationLongitude(dto.destination().point().lon());
        trip.setStartedAt(Instant.now());
        trips.save(trip);
        route.setTripId(trip.getId());
        routes.save(route);
        addPoint(trip, "ORIGIN", dto.origin().point());
        addPoint(trip, "DESTINATION", dto.destination().point());
        addEvent(trip, "STARTED");
        return mapper.toDto(trip);
    }

    @Transactional
    public TripDtos.TripDto reroute(Long userId, Long tripId, TripDtos.Reroute request) {
        Trip trip = loadActive(userId, tripId);
        TripRoute route = routing.load(userId, request.routeId());
        route.setTripId(tripId);
        routes.save(route);
        trip.setRerouteCount(trip.getRerouteCount() + 1);
        addPoint(trip, "REROUTE", request.position());
        addEvent(trip, "REROUTED");
        return mapper.toDto(trip);
    }

    /** La position n'est enregistrée que si le trajet est partagé ; sinon elle est ignorée. */
    @Transactional
    public void updatePosition(Long userId, Long tripId, TripDtos.Position request) {
        Trip trip = loadActive(userId, tripId);
        if (!shares.existsActive(tripId, Instant.now())) {
            return;
        }
        trip.setLastLatitude(request.position().lat());
        trip.setLastLongitude(request.position().lon());
        trip.setLastPositionAt(Instant.now());
        trip.setRemainingM(request.remainingM());
        trip.setRemainingS(request.remainingS());
    }

    @Transactional
    public TripDtos.TripDto finish(Long userId, Long tripId, TripDtos.FinishTrip request) {
        Trip trip = loadActive(userId, tripId);
        trip.setDistanceM(request.distanceM());
        close(trip, request.arrived() ? TripStatus.FINISHED : TripStatus.CANCELLED);
        if (request.arrived()) {
            notifications.notify(userId, NotificationType.TRIP_FINISHED, trip.getDestinationLabel(), null);
        }
        return mapper.toDto(trip);
    }

    @Transactional(readOnly = true)
    public PageResponse<TripDtos.TripDto> history(Long userId, int page, int size) {
        return PageResponse.of(trips.findByUserIdAndStatusNotOrderByIdDesc(userId, TripStatus.IN_PROGRESS,
                PageResponse.request(page, size)), mapper::toDto);
    }

    @Transactional(readOnly = true)
    public TripDtos.TripDetail get(Long userId, Long tripId) {
        Trip trip = load(userId, tripId);
        return new TripDtos.TripDetail(mapper.toDto(trip),
                events.findByTripIdOrderById(tripId).stream()
                        .map(e -> new TripDtos.TripEventDto(e.getEventType(), e.getCreatedAt())).toList(),
                routes.findFirstByTripIdOrderByIdDesc(tripId).map(routing::read).orElse(null));
    }

    @Transactional
    public void delete(Long userId, Long tripId) {
        Trip trip = load(userId, tripId);
        if (trip.getStatus() == TripStatus.IN_PROGRESS) {
            throw BusinessException.conflict("TRIP_IN_PROGRESS");
        }
        trips.delete(trip);
    }

    @Transactional
    public void deleteHistory(Long userId) {
        trips.deleteHistory(userId);
    }

    @Transactional(readOnly = true)
    public Trip load(Long userId, Long tripId) {
        return trips.findByIdAndUserId(tripId, userId).orElseThrow(() -> BusinessException.notFound("TRIP_NOT_FOUND"));
    }

    public void addEvent(Trip trip, String type) {
        events.save(new TripEvent(trip.getId(), type));
    }

    private Trip loadActive(Long userId, Long tripId) {
        Trip trip = load(userId, tripId);
        if (trip.getStatus() != TripStatus.IN_PROGRESS) {
            throw BusinessException.conflict("TRIP_ENDED");
        }
        return trip;
    }

    private void close(Trip trip, TripStatus status) {
        trip.setStatus(status);
        trip.setEndedAt(Instant.now());
        trip.setLastLatitude(null);
        trip.setLastLongitude(null);
        trip.setLastPositionAt(null);
        trip.setRemainingM(null);
        trip.setRemainingS(null);
        addEvent(trip, status.name());
    }

    private void addPoint(Trip trip, String type, GeoPoint point) {
        points.save(new TripRoutePoint(trip.getId(), type, point.lat(), point.lon()));
    }

    /** Applique la durée de conservation choisie par chacun et clôt les trajets oubliés depuis 24 heures. */
    @Transactional
    @Scheduled(cron = "0 0 4 * * *")
    public void maintain() {
        Instant now = Instant.now();
        users.findByHistoryRetentionDaysIsNotNull().forEach(u -> trips.deleteHistoryBefore(u.getId(),
                now.minus(Duration.ofDays(u.getHistoryRetentionDays()))));
        trips.findByStatusAndStartedAtBefore(TripStatus.IN_PROGRESS, now.minus(Duration.ofHours(24)))
                .forEach(t -> close(t, TripStatus.CANCELLED));
    }
}
