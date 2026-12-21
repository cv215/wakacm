package com.wakacm.location;

/**
 * Lieu trouvé par la recherche.
 *
 * @param source WAKACM (référentiel interne, validé) ou OSM (OpenStreetMap)
 * @param type        code de catégorie, ex. CROSSROADS, PHARMACY, CITY
 * @param openingTime heure d'ouverture « HH:mm » d'un lieu WAKACM qui en a (heure du Cameroun), sinon null
 * @param closingTime heure de fermeture « HH:mm », sinon null
 */
public record Place(String source, String type, String name, String detail, double lat, double lon,
                    Integer distanceM, Long businessId, String openingTime, String closingTime) {
    /** Lieu sans horaires connus. */
    public Place(String source, String type, String name, String detail, double lat, double lon, Integer distanceM,
                 Long businessId) {
        this(source, type, name, detail, lat, lon, distanceM, businessId, null, null);
    }
}
