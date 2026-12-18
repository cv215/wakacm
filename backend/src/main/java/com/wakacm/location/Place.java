package com.wakacm.location;

/**
 * Lieu trouvé par la recherche.
 *
 * @param source WAKACM (référentiel interne, validé) ou OSM (OpenStreetMap)
 * @param type   code de catégorie, ex. CROSSROADS, PHARMACY, CITY
 */
public record Place(String source, String type, String name, String detail, double lat, double lon,
                    Integer distanceM, Long businessId) {}
