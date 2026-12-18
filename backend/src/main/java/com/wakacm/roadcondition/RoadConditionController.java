package com.wakacm.roadcondition;

import com.wakacm.common.PageResponse;
import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.landmark.ContributionStatus;
import com.wakacm.report.Decision;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.validation.Valid;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class RoadConditionController {
    private final RoadConditionService service;
    private final RateLimiter rateLimiter;

    @PostMapping("/api/v1/road-conditions")
    @ResponseStatus(HttpStatus.CREATED)
    @RequiresFeature(FeatureCode.ROAD_RATINGS)
    public RoadConditionDtos.RoadConditionDto rate(@AuthenticationPrincipal AppPrincipal me,
                                                   @Valid @RequestBody RoadConditionDtos.RateRoad request) {
        rateLimiter.check("contribution", me.id().toString(), 20, Duration.ofHours(1));
        return service.rate(me.id(), request);
    }

    @GetMapping("/api/v1/admin/road-conditions")
    @PreAuthorize("hasAuthority('CONTRIBUTIONS_VALIDATE')")
    public PageResponse<RoadConditionDtos.RoadConditionDto> list(
            @RequestParam(defaultValue = "PENDING") ContributionStatus status,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return service.byStatus(status, page, size);
    }

    @PutMapping("/api/v1/admin/road-conditions/{id}")
    @PreAuthorize("hasAuthority('CONTRIBUTIONS_VALIDATE')")
    public RoadConditionDtos.RoadConditionDto decide(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                                     @Valid @RequestBody Decision decision) {
        return service.decide(me, id, decision);
    }
}
