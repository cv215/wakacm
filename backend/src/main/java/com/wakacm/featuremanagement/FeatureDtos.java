package com.wakacm.featuremanagement;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class FeatureDtos {
    private FeatureDtos() {}

    /** Vue publique : uniquement les fonctionnalités accessibles à l'appelant. */
    public record ActiveFeatures(Map<FeatureCode, Map<String, Integer>> features) {}

    public record ConfigDto(String key, int value, int min, int max) {}

    /**
     * @param blockedBy modules requis qui ne sont pas actifs : celui-ci reste sans effet tant qu'ils sont coupés
     */
    public record AdminFeature(Long id, FeatureCode code, FeatureState state, int percentage, Instant startsAt,
                               Instant endsAt, List<ConfigDto> configuration, FeatureDelivery delivery, boolean paid,
                               List<FeatureCode> requires, List<FeatureCode> blockedBy, String reviewNote,
                               String reviewedBy, Instant reviewedAt) {}

    /** @param confirmation code du module, retapé pour activer une fonction payante (seconde confirmation, 11.2) */
    public record UpdateFeature(@NotNull FeatureState state, @NotNull @Min(0) @Max(100) Integer percentage,
                                Map<String, Integer> configuration, String confirmation) {}

    public enum Decision { APPROVE, CHANGES, REJECT }

    /** Décision du Super Admin sur un module présenté ; un motif est obligatoire pour refuser ou demander. */
    public record Review(@NotNull Decision decision, @Size(max = 500) String note) {}

    public record ScheduleFeature(Instant startsAt, Instant endsAt) {}
}
