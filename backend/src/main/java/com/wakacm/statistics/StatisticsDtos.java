package com.wakacm.statistics;

import com.wakacm.administration.AdminDtos;
import java.util.List;

public final class StatisticsDtos {
    private StatisticsDtos() {}

    public record Count(String name, long total) {}

    public record Dashboard(int days, long users, long newUsers, long trips, long periodTrips, long activeTrips,
                            long reports, long pendingReports, long contributions, long pendingContributions,
                            long businesses, List<Count> tripsPerDay, List<Count> tripsPerMode,
                            List<Count> tripsPerCity, List<AdminDtos.LogDto> recentActivity,
                            List<Count> signupsPerDay, List<Count> reportsPerDay, long previousNewUsers,
                            long previousTrips) {}

    /**
     * Élément de la file « À traiter » de l'espace d'administration.
     *
     * @param key   REPORTS, CONTRIBUTIONS, PHOTOS ou ERRORS
     * @param count éléments qui attendent une décision
     */
    public record QueueItem(String key, long count) {}
}
