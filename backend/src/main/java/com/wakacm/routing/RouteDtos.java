package com.wakacm.routing;

import com.wakacm.common.GeoPoint;
import com.wakacm.report.ReportDtos;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.List;

public final class RouteDtos {
    private RouteDtos() {}

    public record Endpoint(@NotBlank @Size(max = 200) String label, @NotNull @Valid GeoPoint point) {}

    public record CalculateRequest(@NotNull @Valid Endpoint origin, @NotNull @Valid Endpoint destination,
                                   @NotNull TransportMode mode, @Pattern(regexp = "fr|en") String language) {}

    /** Repère situé le long du trajet, avec sa distance depuis le départ. */
    public record RouteLandmark(String name, String category, double lat, double lon, int alongM) {}

    /**
     * @param roadRating note moyenne (1 à 5) issue d'évaluations validées ; absente si aucune n'existe
     * @param shape      polyline encodée, précision 6
     * @param language   langue des instructions ; absente des trajets enregistrés par les anciennes versions
     */
    public record RouteDto(Long id, boolean recommended, TransportMode mode, Endpoint origin, Endpoint destination,
                           int distanceM, int durationS, String shape, List<RouteStep> steps,
                           List<RouteLandmark> landmarks, List<ReportDtos.AlertDto> alerts, Double roadRating,
                           boolean toll, boolean highway, boolean ferry, String language) {}

    /** Instructions d'un itinéraire déjà calculé, dans une autre langue. */
    public record RouteTranslation(Long id, String language, List<RouteStep> steps) {}

    /**
     * @param trafficAware toujours faux : aucun fournisseur de trafic en temps réel n'est branché
     * @param avoided      nombre de blocages validés que le calcul a contournés
     */
    public record CalculateResponse(List<RouteDto> routes, boolean trafficAware, int avoided) {}
}
