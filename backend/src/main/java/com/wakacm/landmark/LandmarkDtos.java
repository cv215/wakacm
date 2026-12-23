package com.wakacm.landmark;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class LandmarkDtos {
    private LandmarkDtos() {}

    /** Heure au format 24 h « HH:mm », de 00:00 à 23:59. */
    static final String TIME = "^([01]\\d|2[0-3]):[0-5]\\d$";

    public record LandmarkDto(Long id, String name, List<String> localNames, String category, String description,
                              String city, String neighborhood, String sector, String address, double lat, double lon, ContributionStatus status,
                              String photoPath, boolean photoChecked, Double accuracyM, Instant createdAt,
                              String openingTime, String closingTime, List<String> fixIssues, String fixComment) {}

    /** Ce qu'un examinateur peut demander de corriger. */
    public static final String FIX_ISSUE = "PHOTO|POSITION|NAME|CATEGORY|HOURS|DESCRIPTION|OTHER";

    /** Demande de correction envoyée à l'auteur : au moins un problème, et un message facultatif. */
    public record FixRequest(@NotEmpty @Size(max = 7) List<@NotNull @Pattern(regexp = FIX_ISSUE) String> issues,
                             @Size(max = 500) String comment) {}

    /**
     * Proposition faite sur place : la ville et le quartier se déduisent de la position.
     *
     * @param neighborhood quartier choisi parmi les voisins ; sinon, le plus proche est retenu
     * @param sector       autre nom du quartier ou secteur, facultatif
     * @param accuracyM    précision du GPS
     * @param openingTime  heure d'ouverture « HH:mm », obligatoire sauf pour un domicile
     * @param closingTime  heure de fermeture « HH:mm », obligatoire sauf pour un domicile
     */
    public record Contribution(
            @NotBlank @Size(max = 150) String name,
            @Size(max = 10) List<@NotBlank @Size(max = 150) String> localNames,
            @NotBlank String category,
            @Size(max = 1000) String description,
            @Size(max = 100) String neighborhood,
            @Size(max = 100) String sector,
            @NotNull Double lat, @NotNull Double lon,
            @PositiveOrZero Double accuracyM,
            @Pattern(regexp = TIME) String openingTime,
            @Pattern(regexp = TIME) String closingTime) {}

    public record SaveLandmark(
            @NotBlank @Size(max = 150) String name,
            @Size(max = 10) List<@NotBlank @Size(max = 150) String> localNames,
            @NotBlank String category,
            @Size(max = 1000) String description,
            @NotBlank @Size(max = 100) String city,
            @NotBlank @Size(max = 100) String neighborhood,
            @Size(max = 100) String sector,
            @NotNull Double lat, @NotNull Double lon,
            @Pattern(regexp = TIME) String openingTime,
            @Pattern(regexp = TIME) String closingTime) {}
}
