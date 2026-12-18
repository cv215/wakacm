package com.wakacm.routing;

import com.wakacm.report.ReportType;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Meilleur compromis entre durée, distance, état des routes et sécurité. Le score est une durée équivalente
 * en secondes (le plus bas gagne) : durée + 30 s par km + pénalités fondées sur des informations validées.
 */
@Component
public class RouteScorer {
    private static final double SECONDS_PER_KM = 30;
    private static final double MAX_ROAD_STATE_PENALTY = 0.4;

    private static final Map<ReportType, Integer> PENALTY = Map.of(
            ReportType.ROAD_BLOCKED, 3600,
            ReportType.ROAD_IMPASSABLE, 3600,
            ReportType.ACCIDENT, 600,
            ReportType.TRAFFIC_JAM, 480,
            ReportType.ROADWORKS, 300,
            ReportType.ROAD_DEGRADED, 240,
            ReportType.DANGEROUS_INTERSECTION, 180,
            ReportType.ACCIDENT_PRONE_AREA, 240);

    /** @param roadRating note moyenne validée de 1 à 5, ou null si inconnue (aucune pénalité supposée) */
    public double score(int durationS, int distanceM, TransportMode mode, Double roadRating, List<ReportType> alerts) {
        double score = durationS + distanceM / 1000.0 * SECONDS_PER_KM;
        if (roadRating != null) {
            score += durationS * MAX_ROAD_STATE_PENALTY * (5 - roadRating) / 4;
        }
        for (ReportType alert : alerts) {
            score += penalty(alert, mode);
        }
        return score;
    }

    private double penalty(ReportType type, TransportMode mode) {
        double base = PENALTY.getOrDefault(type, 0);
        if (type == ReportType.TRAFFIC_JAM) {
            // Un bouchon ne gêne ni un piéton ni un vélo, et moins une moto qu'une voiture.
            return switch (mode) {
                case WALK, BICYCLE -> 0;
                case MOTORCYCLE -> base / 2;
                case CAR -> base;
            };
        }
        return base;
    }
}
