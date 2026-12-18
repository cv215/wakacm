package com.wakacm.routing;

import static org.assertj.core.api.Assertions.assertThat;

import com.wakacm.report.ReportType;
import java.util.List;
import org.junit.jupiter.api.Test;

class RouteScorerTest {
    private final RouteScorer scorer = new RouteScorer();

    @Test
    void shorterAndFasterWins() {
        assertThat(scorer.score(600, 4000, TransportMode.CAR, null, List.of()))
                .isLessThan(scorer.score(700, 5000, TransportMode.CAR, null, List.of()));
    }

    @Test
    void validatedBlockageOutweighsALongDetour() {
        assertThat(scorer.score(600, 4000, TransportMode.CAR, null, List.of(ReportType.ROAD_BLOCKED)))
                .isGreaterThan(scorer.score(1500, 12000, TransportMode.CAR, null, List.of()));
    }

    @Test
    void trafficJamDependsOnMode() {
        List<ReportType> jam = List.of(ReportType.TRAFFIC_JAM);
        double none = scorer.score(600, 4000, TransportMode.WALK, null, List.of());
        assertThat(scorer.score(600, 4000, TransportMode.WALK, null, jam)).isEqualTo(none);
        assertThat(scorer.score(600, 4000, TransportMode.MOTORCYCLE, null, jam))
                .isLessThan(scorer.score(600, 4000, TransportMode.CAR, null, jam));
    }

    @Test
    void unknownRoadStateIsNotPenalised() {
        assertThat(scorer.score(600, 4000, TransportMode.CAR, null, List.of()))
                .isEqualTo(scorer.score(600, 4000, TransportMode.CAR, 5.0, List.of()));
        assertThat(scorer.score(600, 4000, TransportMode.CAR, 1.0, List.of()))
                .isGreaterThan(scorer.score(600, 4000, TransportMode.CAR, 4.0, List.of()));
    }
}
