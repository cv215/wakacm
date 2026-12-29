package com.wakacm.location;

import com.wakacm.common.GeoUtils;
import com.wakacm.exception.BusinessException;
import java.io.IOException;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.extern.slf4j.Slf4j;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/** Géocodage par l'annuaire intégré. Photon n'est consulté que pour ce que l'annuaire ignore. */
@Slf4j
@Component
public class CameroonPlaces implements GeocodingProvider {
    private static final int NEAR_M = 250;
    private static final int AREA_M = 4000;

    /**
     * Catégories qu'on peut chercher autour de soi. HOME (domicile) : maisons enregistrées par les utilisateurs et
     * publiées après modération ; l'annuaire intégré n'en contient pas, la liste vient alors de la base.
     */
    static final Set<String> NEARBY = Stream.concat(PhotonGeocodingProvider.TAGS.keySet().stream(),
            Stream.of("CROSSROADS", "CHIEFDOM", "HOME")).collect(Collectors.toUnmodifiableSet());

    private final PlaceIndex index;
    private final PhotonGeocodingProvider photon;

    public CameroonPlaces(PhotonGeocodingProvider photon) throws IOException {
        this.photon = photon;
        this.index = new PlaceIndex(new ClassPathResource("places/cameroun.tsv.gz").getInputStream());
        log.info("Annuaire des lieux : {} lieux chargés", index.size());
    }

    @Override
    public List<Place> search(String text, Double nearLat, Double nearLon, String language, int limit) {
        List<Place> found = index.search(text, nearLat, nearLon, limit).stream().map(PlaceIndex.Hit::place).toList();
        if (!found.isEmpty()) {
            return found;
        }
        try {
            return photon.search(text, nearLat, nearLon, language, limit);
        } catch (BusinessException e) {
            return List.of(); // L'annuaire a répondu : ce nom lui est inconnu, ce n'est pas une panne.
        }
    }

    @Override
    public List<Place> nearby(String category, double lat, double lon, int radiusMeters, String language, int limit) {
        if (!NEARBY.contains(category)) {
            throw BusinessException.badRequest("CATEGORY_UNKNOWN");
        }
        return index.around(lat, lon, radiusMeters, limit, category::equals);
    }

    /** Lieu connu tout proche, sinon le quartier. */
    @Override
    public Place reverse(double lat, double lon, String language) {
        return index.notable(GeoUtils.BoundingBox.around(lat, lon, NEAR_M), 3, 1).stream().findFirst()
                .or(() -> index.around(lat, lon, AREA_M, 1, type -> List.of("NEIGHBORHOOD", "VILLAGE", "CITY")
                        .contains(type)).stream().findFirst())
                .orElse(null);
    }

    @Override
    public List<Place> neighborhoods(double lat, double lon) {
        return index.neighborhoods(lat, lon);
    }

    @Override
    public String town(double lat, double lon) {
        return index.town(lat, lon);
    }

    @Override
    public List<Place> notable(GeoUtils.BoundingBox box, double minWeight, int limit) {
        return index.notable(box, minWeight, limit);
    }

    @Override
    public boolean isAvailable() {
        return index.size() > 0;
    }
}
