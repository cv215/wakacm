package com.wakacm.report;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class ReportDtos {
    private ReportDtos() {}

    public record CreateReport(@NotNull ReportType type, @Size(max = 1000) String description,
                               @NotNull Double lat, @NotNull Double lon) {}

    public record ReportDto(Long id, ReportType type, ReportStatus status, String description, double lat, double lon,
                            Instant createdAt, Instant expiresAt, List<Long> photoIds) {}

    /** Alerte publique : uniquement des signalements validés, sans information sur leur auteur. */
    public record AlertDto(Long id, ReportType type, double lat, double lon, Instant validatedAt) {}
}
