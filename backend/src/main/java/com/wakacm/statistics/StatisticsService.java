package com.wakacm.statistics;

import com.wakacm.administration.AdminLogService;
import com.wakacm.business.BusinessRepository;
import com.wakacm.landmark.ContributionStatus;
import com.wakacm.landmark.LandmarkRepository;
import com.wakacm.report.ReportRepository;
import com.wakacm.report.ReportStatus;
import com.wakacm.roadcondition.RoadConditionRepository;
import com.wakacm.trip.TripRepository;
import com.wakacm.trip.TripStatus;
import com.wakacm.user.UserRepository;
import java.time.LocalDate;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class StatisticsService {
    private final UserRepository users;
    private final TripRepository trips;
    private final ReportRepository reports;
    private final LandmarkRepository landmarks;
    private final RoadConditionRepository roadConditions;
    private final BusinessRepository businesses;
    private final AdminLogService logs;

    @Transactional(readOnly = true)
    public StatisticsDtos.Dashboard dashboard(int requestedDays) {
        int days = Math.min(Math.max(requestedDays, 1), 365);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        LocalDate firstDay = today.minusDays(days - 1L);
        Instant since = firstDay.atStartOfDay(ZoneOffset.UTC).toInstant();
        return new StatisticsDtos.Dashboard(days, users.count(), users.countByCreatedAtAfter(since), trips.count(),
                trips.countByStartedAtAfter(since), trips.countByStatus(TripStatus.IN_PROGRESS), reports.count(),
                reports.countByStatus(ReportStatus.PENDING),
                landmarks.countByCreatedByIsNotNull() + roadConditions.count(),
                landmarks.countByStatus(ContributionStatus.PENDING)
                        + roadConditions.countByStatus(ContributionStatus.PENDING),
                businesses.count(), everyDay(trips.countPerDay(since), firstDay, today),
                counts(trips.countPerMode(since)), counts(trips.countPerCity(since)), logs.list(null, 0, 8).items());
    }

    /** Ajoute les jours sans trajet, pour que la courbe ne masque pas les creux. */
    private static List<StatisticsDtos.Count> everyDay(List<TripRepository.NamedCount> rows, LocalDate from,
                                                       LocalDate to) {
        Map<String, Long> byDay = rows.stream()
                .collect(Collectors.toMap(TripRepository.NamedCount::getName, TripRepository.NamedCount::getTotal));
        List<StatisticsDtos.Count> result = new ArrayList<>();
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            result.add(new StatisticsDtos.Count(d.toString(), byDay.getOrDefault(d.toString(), 0L)));
        }
        return result;
    }

    private static List<StatisticsDtos.Count> counts(List<TripRepository.NamedCount> rows) {
        return rows.stream().map(r -> new StatisticsDtos.Count(r.getName(), r.getTotal())).toList();
    }
}
