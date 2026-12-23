package com.wakacm.statistics;

import com.wakacm.monitoring.ErrorEventService;
import com.wakacm.security.AppPrincipal;
import java.sql.Timestamp;
import java.util.HashMap;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;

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
    private final JdbcTemplate jdbc;
    private final ErrorEventService errors;

    @Transactional(readOnly = true)
    public StatisticsDtos.Dashboard dashboard(int requestedDays) {
        int days = Math.min(Math.max(requestedDays, 1), 365);
        LocalDate today = LocalDate.now(ZoneOffset.UTC);
        LocalDate firstDay = today.minusDays(days - 1L);
        Instant since = firstDay.atStartOfDay(ZoneOffset.UTC).toInstant();
        Instant previous = firstDay.minusDays(days).atStartOfDay(ZoneOffset.UTC).toInstant();
        return new StatisticsDtos.Dashboard(days, users.count(), users.countByCreatedAtAfter(since), trips.count(),
                trips.countByStartedAtAfter(since), trips.countByStatus(TripStatus.IN_PROGRESS), reports.count(),
                reports.countByStatus(ReportStatus.PENDING),
                landmarks.countByCreatedByIsNotNull() + roadConditions.count(),
                landmarks.countByStatus(ContributionStatus.PENDING)
                        + roadConditions.countByStatus(ContributionStatus.PENDING),
                businesses.count(), everyDay(trips.countPerDay(since), firstDay, today),
                counts(trips.countPerMode(since)), counts(trips.countPerCity(since)), logs.list(null, 0, 8).items(),
                perDay("users", "created_at", since, firstDay, today), perDay("reports", "created_at", since, firstDay, today),
                between("users", "created_at", previous, since), between("trips", "started_at", previous, since));
    }

    /**
     * File « À traiter » : seulement ce que la personne a le droit de traiter. Quelques comptages légers, appelés
     * à chaque changement de page de l'administration pour tenir les pastilles du menu à jour.
     */
    @Transactional(readOnly = true)
    public List<StatisticsDtos.QueueItem> queue(AppPrincipal me) {
        Set<String> can = me.permissions();
        List<StatisticsDtos.QueueItem> items = new ArrayList<>();
        if (can.contains("REPORTS_VALIDATE")) {
            items.add(new StatisticsDtos.QueueItem("REPORTS", reports.countByStatus(ReportStatus.PENDING)));
        }
        if (can.contains("CONTRIBUTIONS_VALIDATE")) {
            items.add(new StatisticsDtos.QueueItem("CONTRIBUTIONS", landmarks.countByStatus(ContributionStatus.PENDING)
                    + roadConditions.countByStatus(ContributionStatus.PENDING)));
        }
        if (can.contains("CONTRIBUTIONS_VALIDATE") || can.contains("LANDMARKS_MANAGE")) {
            items.add(new StatisticsDtos.QueueItem("PHOTOS", landmarks.countByPhotoFileIsNotNullAndPhotoCheckedFalse()));
        }
        if (can.contains("MONITORING_VIEW")) {
            items.add(new StatisticsDtos.QueueItem("ERRORS", errors.summary().open()));
        }
        return items;
    }

    /** Nombre de lignes créées chaque jour (UTC), jours vides compris : sert aux mini-courbes des chiffres clés. */
    private List<StatisticsDtos.Count> perDay(String table, String column, Instant since, LocalDate from, LocalDate to) {
        Map<String, Long> byDay = new HashMap<>();
        jdbc.query("SELECT to_char(" + column + " AT TIME ZONE 'UTC', 'YYYY-MM-DD'), count(*) FROM " + table
                        + " WHERE " + column + " >= ? GROUP BY 1",
                rs -> {
                    byDay.put(rs.getString(1), rs.getLong(2));
                }, Timestamp.from(since));
        List<StatisticsDtos.Count> result = new ArrayList<>();
        for (LocalDate d = from; !d.isAfter(to); d = d.plusDays(1)) {
            result.add(new StatisticsDtos.Count(d.toString(), byDay.getOrDefault(d.toString(), 0L)));
        }
        return result;
    }

    /** Même nombre de jours juste avant la période : permet d'afficher la tendance (hausse ou baisse). */
    private long between(String table, String column, Instant from, Instant to) {
        Long total = jdbc.queryForObject("SELECT count(*) FROM " + table + " WHERE " + column + " >= ? AND " + column
                + " < ?", Long.class, Timestamp.from(from), Timestamp.from(to));
        return total == null ? 0 : total;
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
