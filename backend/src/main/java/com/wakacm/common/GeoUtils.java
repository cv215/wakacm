package com.wakacm.common;

import java.util.ArrayList;
import java.util.List;

public final class GeoUtils {
    private static final double EARTH_RADIUS_M = 6_371_000;

    /** Emprise du Cameroun (avec une petite marge). */
    public static final BoundingBox CAMEROON = new BoundingBox(1.6, 8.3, 13.2, 16.3);

    public record BoundingBox(double south, double west, double north, double east) {
        public boolean contains(double lat, double lon) {
            return lat >= south && lat <= north && lon >= west && lon <= east;
        }

        public BoundingBox expand(double meters) {
            double dLat = Math.toDegrees(meters / EARTH_RADIUS_M);
            double dLon = dLat / Math.max(0.1, Math.cos(Math.toRadians((south + north) / 2)));
            return new BoundingBox(south - dLat, west - dLon, north + dLat, east + dLon);
        }

        public static BoundingBox around(double lat, double lon, double meters) {
            return new BoundingBox(lat, lon, lat, lon).expand(meters);
        }
    }

    private GeoUtils() {}

    public static double distance(double lat1, double lon1, double lat2, double lon2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.pow(Math.sin(dLat / 2), 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.pow(Math.sin(dLon / 2), 2);
        return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
    }

    /** Décode une polyligne encodée avec une précision de 1e-6 (format Valhalla). */
    public static List<GeoPoint> decodePolyline6(String encoded) {
        List<GeoPoint> points = new ArrayList<>();
        int index = 0;
        long lat = 0;
        long lon = 0;
        while (index < encoded.length()) {
            long[] delta = new long[2];
            for (int i = 0; i < 2; i++) {
                int shift = 0;
                long result = 0;
                int b;
                do {
                    b = encoded.charAt(index++) - 63;
                    result |= (long) (b & 0x1f) << shift;
                    shift += 5;
                } while (b >= 0x20);
                delta[i] = (result & 1) != 0 ? ~(result >> 1) : result >> 1;
            }
            lat += delta[0];
            lon += delta[1];
            points.add(new GeoPoint(lat / 1e6, lon / 1e6));
        }
        return points;
    }

    public static BoundingBox bounds(List<GeoPoint> points) {
        double s = 90, w = 180, n = -90, e = -180;
        for (GeoPoint p : points) {
            s = Math.min(s, p.lat());
            n = Math.max(n, p.lat());
            w = Math.min(w, p.lon());
            e = Math.max(e, p.lon());
        }
        return new BoundingBox(s, w, n, e);
    }

    /** Position d'un point par rapport à une ligne : écart latéral et distance parcourue depuis le départ (m). */
    public record Projection(double offset, double along) {}

    public static Projection project(List<GeoPoint> line, double lat, double lon) {
        double cos = Math.cos(Math.toRadians(lat));
        double best = Double.MAX_VALUE;
        double bestAlong = 0;
        double travelled = 0;
        for (int i = 0; i < line.size() - 1; i++) {
            GeoPoint a = line.get(i);
            GeoPoint b = line.get(i + 1);
            double ax = Math.toRadians(a.lon() - lon) * cos * EARTH_RADIUS_M;
            double ay = Math.toRadians(a.lat() - lat) * EARTH_RADIUS_M;
            double dx = Math.toRadians(b.lon() - a.lon()) * cos * EARTH_RADIUS_M;
            double dy = Math.toRadians(b.lat() - a.lat()) * EARTH_RADIUS_M;
            double length = Math.hypot(dx, dy);
            double t = length == 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (length * length)));
            double offset = Math.hypot(ax + t * dx, ay + t * dy);
            if (offset < best) {
                best = offset;
                bestAlong = travelled + t * length;
            }
            travelled += length;
        }
        return new Projection(best, bestAlong);
    }
}
