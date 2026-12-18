package com.wakacm.featuremanagement;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class FeatureDtos {
    private FeatureDtos() {}

    /** Vue publique : uniquement les fonctionnalités accessibles à l'appelant. */
    public record ActiveFeatures(Map<FeatureCode, Map<String, Integer>> features) {}

    public record ConfigDto(String key, int value, int min, int max) {}

    public record AdminFeature(Long id, FeatureCode code, FeatureState state, int percentage, Instant startsAt,
                               Instant endsAt, List<ConfigDto> configuration) {}

    public record UpdateFeature(@NotNull FeatureState state, @NotNull @Min(0) @Max(100) Integer percentage,
                                Map<String, Integer> configuration) {}

    public record ScheduleFeature(Instant startsAt, Instant endsAt) {}
}
