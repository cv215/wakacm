package com.wakacm.roadcondition;

import com.wakacm.landmark.ContributionStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class RoadConditionDtos {
    private RoadConditionDtos() {}

    public record RateRoad(@Size(max = 150) String roadName, @NotNull @Min(1) @Max(5) Integer rating,
                           @Size(max = 500) String comment, @NotNull Double lat, @NotNull Double lon) {}

    public record RoadConditionDto(Long id, String roadName, int rating, String comment, double lat, double lon,
                                   ContributionStatus status, Instant createdAt) {}
}
