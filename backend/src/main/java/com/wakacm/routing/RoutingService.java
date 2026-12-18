package com.wakacm.routing;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wakacm.common.GeoPoint;
import com.wakacm.common.GeoUtils;
import com.wakacm.exception.BusinessException;
import com.wakacm.geography.Neighborhood;
import com.wakacm.geography.NeighborhoodRepository;
import com.wakacm.landmark.Landmark;
import com.wakacm.landmark.LandmarkRepository;
import com.wakacm.report.ReportDtos;
import com.wakacm.report.ReportService;
import com.wakacm.report.ReportType;
import com.wakacm.roadcondition.RoadConditionService;
import com.wakacm.routing.RouteDtos.CalculateRequest;
import com.wakacm.routing.RouteDtos.CalculateResponse;
import com.wakacm.routing.RouteDtos.RouteDto;
import com.wakacm.routing.RouteDtos.RouteLandmark;
import com.wakacm.routing.RouteDtos.RouteTranslation;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RoutingService {
    private static final double ALERT_CORRIDOR_M = 40;
    private static final double LANDMARK_CORRIDOR_M = 70;
    private static final double NEIGHBORHOOD_CORRIDOR_M = 400;
    private static final int MAX_AVOIDED = 30;
    private static final Set<ReportType> BLOCKING = Set.of(ReportType.ROAD_BLOCKED, ReportType.ROAD_IMPASSABLE);

    private record Candidate(RouteDto route, double score) {}

    private final RoutingProvider provider;
    private final RouteScorer scorer;
    private final ReportService reports;
    private final RoadConditionService roadConditions;
    private final LandmarkRepository landmarks;
    private final NeighborhoodRepository neighborhoods;
    private final TripRouteRepository routes;
    private final ObjectMapper json;

    public CalculateResponse calculate(Long userId, CalculateRequest request) {
        GeoPoint from = request.origin().point();
        GeoPoint to = request.destination().point();
        if (!GeoUtils.CAMEROON.contains(from.lat(), from.lon()) || !GeoUtils.CAMEROON.contains(to.lat(), to.lon())) {
            throw BusinessException.badRequest("OUTSIDE_COVERAGE");
        }
        if (GeoUtils.distance(from.lat(), from.lon(), to.lat(), to.lon()) < 10) {
            throw BusinessException.badRequest("SAME_ORIGIN_DESTINATION");
        }
        List<GeoPoint> avoid = blocked(from, to);
        List<ProviderRoute> found = provider.route(from, to, request.mode(), request.language(), avoid);

        List<Candidate> candidates = found.stream().map(r -> enrich(r, request))
                .sorted(Comparator.comparingDouble(Candidate::score)).toList();
        List<RouteDto> saved = new ArrayList<>();
        for (int i = 0; i < candidates.size(); i++) {
            saved.add(persist(userId, candidates.get(i).route(), i == 0));
        }
        return new CalculateResponse(saved, false, avoid.size());
    }

    /**
     * Instructions des mêmes itinéraires dans une autre langue. Ils partagent départ, arrivée et mode : un seul calcul
     * suffit. Un itinéraire dont le tracé a changé entre-temps est omis plutôt que traduit de travers.
     */
    public List<RouteTranslation> translate(Long userId, List<Long> ids, String language) {
        List<RouteDto> known = ids.stream().map(id -> read(load(userId, id))).toList();
        RouteDto first = known.get(0);
        GeoPoint from = first.origin().point();
        GeoPoint to = first.destination().point();
        List<ProviderRoute> found = provider.route(from, to, first.mode(), language, blocked(from, to));
        return known.stream().flatMap(route -> found.stream().filter(f -> f.shape().equals(route.shape())).limit(1)
                .map(f -> new RouteTranslation(route.id(), language, f.steps()))).toList();
    }

    @Transactional(readOnly = true)
    public RouteDto get(Long userId, Long id) {
        return read(load(userId, id));
    }

    public TripRoute load(Long userId, Long id) {
        return routes.findByIdAndUserId(id, userId).orElseThrow(() -> BusinessException.notFound("ROUTE_EXPIRED"));
    }

    public RouteDto read(TripRoute route) {
        try {
            return withId(json.readValue(route.getPayload(), RouteDto.class), route.getId());
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Blocages validés que le calcul doit contourner. */
    private List<GeoPoint> blocked(GeoPoint from, GeoPoint to) {
        return reports.activeAlerts(GeoUtils.bounds(List.of(from, to)).expand(5000)).stream()
                .filter(a -> BLOCKING.contains(a.type())).limit(MAX_AVOIDED)
                .map(a -> new GeoPoint(a.lat(), a.lon())).toList();
    }

    private static String language(String requested) {
        return "en".equals(requested) ? "en" : "fr";
    }

    private Candidate enrich(ProviderRoute r, CalculateRequest request) {
        List<GeoPoint> line = GeoUtils.decodePolyline6(r.shape());
        GeoUtils.BoundingBox box = GeoUtils.bounds(line);
        List<ReportDtos.AlertDto> alerts = reports.activeAlerts(box.expand(ALERT_CORRIDOR_M)).stream()
                .filter(a -> GeoUtils.project(line, a.lat(), a.lon()).offset() <= ALERT_CORRIDOR_M).toList();
        Double rating = roadConditions.averageAlong(line);
        double score = scorer.score(r.durationS(), r.distanceM(), request.mode(), rating,
                alerts.stream().map(ReportDtos.AlertDto::type).toList());
        return new Candidate(new RouteDto(null, false, request.mode(), request.origin(), request.destination(),
                r.distanceM(), r.durationS(), r.shape(), r.steps(), landmarksAlong(line, box), alerts, rating,
                r.toll(), r.highway(), r.ferry(), language(request.language())), score);
    }

    /** Repères et quartiers du référentiel traversés, dans l'ordre du trajet. */
    private List<RouteLandmark> landmarksAlong(List<GeoPoint> line, GeoUtils.BoundingBox box) {
        GeoUtils.BoundingBox near = box.expand(LANDMARK_CORRIDOR_M);
        GeoUtils.BoundingBox wide = box.expand(NEIGHBORHOOD_CORRIDOR_M);
        Stream<RouteLandmark> points = landmarks
                .findApprovedInBox(near.south(), near.west(), near.north(), near.east()).stream()
                .flatMap(l -> along(line, l, LANDMARK_CORRIDOR_M));
        Stream<RouteLandmark> areas = neighborhoods
                .findInBox(wide.south(), wide.west(), wide.north(), wide.east(), PageRequest.of(0, 300)).stream()
                .flatMap(n -> along(line, n, NEIGHBORHOOD_CORRIDOR_M));
        return Stream.concat(points, areas).sorted(Comparator.comparingInt(RouteLandmark::alongM)).limit(40).toList();
    }

    private Stream<RouteLandmark> along(List<GeoPoint> line, Landmark l, double corridor) {
        return along(line, l.getName(), l.getCategory().getCode(), l.getLatitude(), l.getLongitude(), corridor);
    }

    private Stream<RouteLandmark> along(List<GeoPoint> line, Neighborhood n, double corridor) {
        return along(line, n.getName(), "NEIGHBORHOOD", n.getLatitude(), n.getLongitude(), corridor);
    }

    private Stream<RouteLandmark> along(List<GeoPoint> line, String name, String category, double lat, double lon,
                                        double corridor) {
        GeoUtils.Projection p = GeoUtils.project(line, lat, lon);
        return p.offset() > corridor ? Stream.empty()
                : Stream.of(new RouteLandmark(name, category, lat, lon, (int) p.along()));
    }

    private RouteDto persist(Long userId, RouteDto route, boolean recommended) {
        RouteDto dto = new RouteDto(null, recommended, route.mode(), route.origin(), route.destination(),
                route.distanceM(), route.durationS(), route.shape(), route.steps(), route.landmarks(), route.alerts(),
                route.roadRating(), route.toll(), route.highway(), route.ferry(), route.language());
        TripRoute entity = new TripRoute();
        entity.setUserId(userId);
        entity.setMode(dto.mode());
        entity.setOriginLabel(dto.origin().label());
        entity.setDestinationLabel(dto.destination().label());
        entity.setDistanceM(dto.distanceM());
        entity.setDurationS(dto.durationS());
        entity.setShape(dto.shape());
        try {
            entity.setPayload(json.writeValueAsString(dto));
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        return withId(dto, routes.save(entity).getId());
    }

    private static RouteDto withId(RouteDto r, Long id) {
        return new RouteDto(id, r.recommended(), r.mode(), r.origin(), r.destination(), r.distanceM(), r.durationS(),
                r.shape(), r.steps(), r.landmarks(), r.alerts(), r.roadRating(), r.toll(), r.highway(), r.ferry(),
                r.language());
    }

    @Transactional
    @Scheduled(cron = "0 45 * * * *")
    public void purgeUnused() {
        routes.deleteUnusedBefore(Instant.now().minus(Duration.ofHours(24)));
    }
}
