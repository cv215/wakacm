package com.wakacm.common;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import java.util.List;
import org.junit.jupiter.api.Test;

class GeoUtilsTest {
    private final List<GeoPoint> line = List.of(new GeoPoint(3.86, 11.50), new GeoPoint(3.86, 11.52));

    @Test
    void decodesValhallaPolyline() {
        List<GeoPoint> points = GeoUtils.decodePolyline6("qmslFkjn}T|GnDfSca@");
        assertThat(points).hasSize(3);
        assertThat(points.get(0).lat()).isCloseTo(3.893481, within(1e-6));
        assertThat(points.get(0).lon()).isCloseTo(11.509430, within(1e-4));
    }

    @Test
    void projectsPointOntoLine() {
        GeoUtils.Projection p = GeoUtils.project(line, 3.8609, 11.51);
        assertThat(p.offset()).isCloseTo(100, within(2.0));
        assertThat(p.along()).isCloseTo(1109, within(5.0));
    }

    @Test
    void cameroonBoundsExcludeParis() {
        assertThat(GeoUtils.CAMEROON.contains(3.8667, 11.5167)).isTrue();
        assertThat(GeoUtils.CAMEROON.contains(48.85, 2.35)).isFalse();
    }
}
