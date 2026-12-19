package com.wakacm.landmark;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class LandmarkDtos {
    private LandmarkDtos() {}

    public record LandmarkDto(Long id, String name, List<String> localNames, String category, String description,
                              String city, String neighborhood, String sector, String address, double lat, double lon, ContributionStatus status,
                              String photoPath, boolean photoChecked, Double accuracyM, Instant createdAt) {}

    /**
     * Proposition faite sur place : la ville et le quartier se déduisent de la position.
     *
     * @param neighborhood quartier choisi parmi les voisins ; sinon, le plus proche est retenu
     * @param sector       autre nom du quartier ou secteur, facultatif
     * @param accuracyM    précision du GPS
     */
    public record Contribution(
            @NotBlank @Size(max = 150) String name,
            @Size(max = 10) List<@NotBlank @Size(max = 150) String> localNames,
            @NotBlank String category,
            @Size(max = 1000) String description,
            @Size(max = 100) String neighborhood,
            @Size(max = 100) String sector,
            @NotNull Double lat, @NotNull Double lon,
            @PositiveOrZero Double accuracyM) {}

    public record SaveLandmark(
            @NotBlank @Size(max = 150) String name,
            @Size(max = 10) List<@NotBlank @Size(max = 150) String> localNames,
            @NotBlank String category,
            @Size(max = 1000) String description,
            @NotBlank @Size(max = 100) String city,
            @NotBlank @Size(max = 100) String neighborhood,
            @Size(max = 100) String sector,
            @NotNull Double lat, @NotNull Double lon) {}
}
