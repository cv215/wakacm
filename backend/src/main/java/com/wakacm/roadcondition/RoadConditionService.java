package com.wakacm.roadcondition;

import com.wakacm.administration.AdminLogService;
import com.wakacm.common.GeoPoint;
import com.wakacm.common.GeoUtils;
import com.wakacm.common.PageResponse;
import com.wakacm.exception.BusinessException;
import com.wakacm.landmark.ContributionStatus;
import com.wakacm.notification.NotificationService;
import com.wakacm.notification.NotificationType;
import com.wakacm.report.Decision;
import com.wakacm.security.AppPrincipal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.OptionalDouble;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class RoadConditionService {
    private static final double CORRIDOR_M = 40;
    /** Une évaluation de plus de six mois ne reflète plus l'état de la route. */
    private static final Duration VALIDITY = Duration.ofDays(180);

    private final RoadConditionRepository repository;
    private final NotificationService notifications;
    private final AdminLogService adminLog;

    @Transactional
    public RoadConditionDtos.RoadConditionDto rate(Long userId, RoadConditionDtos.RateRoad request) {
        if (!GeoUtils.CAMEROON.contains(request.lat(), request.lon())) {
            throw BusinessException.badRequest("OUTSIDE_COVERAGE");
        }
        RoadCondition entity = new RoadCondition();
        entity.setUserId(userId);
        entity.setRoadName(request.roadName());
        entity.setRating(request.rating());
        entity.setComment(request.comment());
        entity.setLatitude(request.lat());
        entity.setLongitude(request.lon());
        entity.setStatus(ContributionStatus.PENDING);
        return toDto(repository.save(entity));
    }

    /** Note moyenne validée le long d'une ligne, ou null si aucune évaluation ne la concerne. */
    @Transactional(readOnly = true)
    public Double averageAlong(List<GeoPoint> line) {
        GeoUtils.BoundingBox box = GeoUtils.bounds(line).expand(CORRIDOR_M);
        OptionalDouble average = repository.findApprovedInBox(box.south(), box.west(), box.north(), box.east(),
                        Instant.now().minus(VALIDITY)).stream()
                .filter(r -> GeoUtils.project(line, r.getLatitude(), r.getLongitude()).offset() <= CORRIDOR_M)
                .mapToInt(RoadCondition::getRating).average();
        return average.isPresent() ? Math.round(average.getAsDouble() * 10) / 10.0 : null;
    }

    @Transactional(readOnly = true)
    public PageResponse<RoadConditionDtos.RoadConditionDto> byStatus(ContributionStatus status, int page, int size) {
        return PageResponse.of(repository.findByStatusOrderByIdDesc(status, PageResponse.request(page, size)),
                this::toDto);
    }

    @Transactional
    public RoadConditionDtos.RoadConditionDto decide(AppPrincipal actor, Long id, Decision decision) {
        RoadCondition entity = repository.findById(id)
                .orElseThrow(() -> BusinessException.notFound("CONTRIBUTION_NOT_FOUND"));
        if (entity.getStatus() != ContributionStatus.PENDING) {
            throw BusinessException.conflict("ALREADY_PROCESSED");
        }
        boolean approved = decision.approved();
        entity.setStatus(approved ? ContributionStatus.APPROVED : ContributionStatus.REJECTED);
        notifications.notify(entity.getUserId(),
                approved ? NotificationType.CONTRIBUTION_APPROVED : NotificationType.CONTRIBUTION_REJECTED,
                entity.getRoadName(), decision.comment());
        adminLog.record(actor, approved ? "ROAD_RATING_APPROVED" : "ROAD_RATING_REJECTED", "road-condition:" + id,
                entity.getRoadName());
        return toDto(entity);
    }

    private RoadConditionDtos.RoadConditionDto toDto(RoadCondition r) {
        return new RoadConditionDtos.RoadConditionDto(r.getId(), r.getRoadName(), r.getRating(), r.getComment(),
                r.getLatitude(), r.getLongitude(), r.getStatus(), r.getCreatedAt());
    }
}
