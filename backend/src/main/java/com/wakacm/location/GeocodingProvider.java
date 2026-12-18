package com.wakacm.location;

import com.wakacm.common.GeoUtils;
import java.util.List;

/** Fournisseur de géocodage. Changer de fournisseur revient à écrire une autre implémentation. */
public interface GeocodingProvider {
    List<Place> search(String text, Double nearLat, Double nearLon, String language, int limit);

    List<Place> nearby(String category, double lat, double lon, int radiusMeters, String language, int limit);

    /** Nom du lieu le plus proche d'une position, ou null. */
    Place reverse(double lat, double lon, String language);

    /** Lieux publics marquants d'une portion de carte, les plus importants d'abord. */
    default List<Place> notable(GeoUtils.BoundingBox box, double minWeight, int limit) {
        return List.of();
    }

    /** Quartiers ou villages autour d'un point, du plus proche au plus lointain. */
    List<Place> neighborhoods(double lat, double lon);

    /** Ville ou commune d'un point ; {@code null} si elle est inconnue. */
    String town(double lat, double lon);

    boolean isAvailable();
}
