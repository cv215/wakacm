package com.wakacm.statistics;

import com.wakacm.administration.AdminDtos;
import java.util.List;

public final class StatisticsDtos {
    private StatisticsDtos() {}

    public record Count(String name, long total) {}

    public record Dashboard(int days, long users, long newUsers, long trips, long periodTrips, long activeTrips,
                            long reports, long pendingReports, long contributions, long pendingContributions,
                            long businesses, List<Count> tripsPerDay, List<Count> tripsPerMode,
                            List<Count> tripsPerCity, List<AdminDtos.LogDto> recentActivity) {}
}
