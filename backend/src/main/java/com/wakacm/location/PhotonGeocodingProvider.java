package com.wakacm.location;

import com.fasterxml.jackson.databind.JsonNode;
import com.wakacm.common.GeoUtils;
import com.fasterxml.jackson.core.type.TypeReference;
import com.wakacm.common.SharedCache;
import com.wakacm.configuration.WakacmProperties;
import com.wakacm.exception.BusinessException;
import java.net.URI;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

/** Photon (Komoot) : géocodeur libre fondé sur OpenStreetMap, en renfort de l'annuaire intégré. */
@Slf4j
@Component
public class PhotonGeocodingProvider {
    /** Catégorie WAKACM vers étiquettes OpenStreetMap. */
    static final Map<String, List<String>> TAGS = Map.ofEntries(
            Map.entry("MARKET", List.of("amenity:marketplace", "shop:mall")),
            Map.entry("SUPERMARKET", List.of("shop:supermarket")),
            Map.entry("HOSPITAL", List.of("amenity:hospital", "amenity:clinic")),
            Map.entry("PHARMACY", List.of("amenity:pharmacy")),
            Map.entry("UNIVERSITY", List.of("amenity:university", "amenity:college")),
            Map.entry("SCHOOL", List.of("amenity:school")),
            Map.entry("RESTAURANT", List.of("amenity:restaurant", "amenity:fast_food")),
            Map.entry("HOTEL", List.of("tourism:hotel", "tourism:guest_house")),
            Map.entry("FUEL", List.of("amenity:fuel")),
            Map.entry("SHOP", List.of("shop:convenience", "shop:general", "shop:variety_store", "shop:clothes",
                    "shop:boutique", "shop:shoes", "shop:hardware", "shop:beauty", "shop:cosmetics",
                    "shop:mobile_phone", "shop:electronics", "shop:bakery", "shop:books", "shop:department_store")),
            Map.entry("GARAGE", List.of("shop:car_repair", "shop:motorcycle")),
            Map.entry("ADMINISTRATION", List.of("amenity:townhall", "office:government", "amenity:police")),
            Map.entry("MONUMENT", List.of("historic:monument", "historic:memorial")),
            Map.entry("TOURISM", List.of("tourism:attraction", "tourism:museum", "tourism:viewpoint")));

    private static final Set<String> SETTLEMENTS = Set.of("city", "town", "village");

    private final RestClient client;
    private final String baseUrl;
    private final SharedCache cache;

    public PhotonGeocodingProvider(RestClient providerRestClient, WakacmProperties properties, SharedCache cache) {
        this.client = providerRestClient;
        this.cache = cache;
        this.baseUrl = properties.geocoding().photonUrl();
    }

    public List<Place> search(String text, Double nearLat, Double nearLon, String language, int limit) {
        GeoUtils.BoundingBox b = GeoUtils.CAMEROON;
        UriComponentsBuilder uri = UriComponentsBuilder.fromUriString(baseUrl).path("/api/")
                .queryParam("q", "{q}").queryParam("limit", limit).queryParam("lang", language)
                .queryParam("bbox", b.west() + "," + b.south() + "," + b.east() + "," + b.north());
        if (nearLat != null && nearLon != null) {
            // Arrondi à ~1 km : améliore le cache et évite de transmettre une position précise à un tiers.
            uri.queryParam("lat", round(nearLat)).queryParam("lon", round(nearLon));
        }
        return parse(fetch(uri.encode().buildAndExpand(text).toUri()));
    }

    private JsonNode fetch(URI uri) {
        // Réponses gardées 6 h (mémoire, et Redis s'il est configuré) : les mêmes recherches reviennent souvent.
        return cache.get("photon", uri.toString(), Duration.ofHours(6), new TypeReference<JsonNode>() {}, () -> {
            try {
                return client.get().uri(uri).retrieve().body(JsonNode.class);
            } catch (RestClientException e) {
                log.warn("Photon indisponible : {}", e.getClass().getSimpleName());
                throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "GEOCODING_UNAVAILABLE");
            }
        });
    }

    private List<Place> parse(JsonNode root) {
        List<Place> places = new ArrayList<>();
        for (JsonNode feature : root.path("features")) {
            JsonNode p = feature.path("properties");
            JsonNode c = feature.path("geometry").path("coordinates");
            double lon = c.path(0).asDouble();
            double lat = c.path(1).asDouble();
            String countryCode = p.path("countrycode").asText("");
            if (!countryCode.isEmpty() && !"CM".equals(countryCode)) {
                continue;
            }
            String name = text(p, "name");
            if (name == null) {
                name = text(p, "street");
            }
            if (name == null) {
                continue;
            }
            Set<String> detail = new LinkedHashSet<>();
            for (String key : List.of("street", "district", "city", "state")) {
                String value = text(p, key);
                if (value != null && !value.equals(name)) {
                    detail.add(value);
                }
            }
            places.add(new Place("OSM", type(p.path("osm_key").asText(), p.path("osm_value").asText(), name), name,
                    String.join(", ", detail), lat, lon, null, null));
        }
        return places;
    }

    static String type(String key, String value, String name) {
        String tag = key + ":" + value;
        for (Map.Entry<String, List<String>> entry : TAGS.entrySet()) {
            if (entry.getValue().contains(tag)) {
                return entry.getKey();
            }
        }
        String lower = name.toLowerCase();
        if (lower.startsWith("carrefour ") || lower.startsWith("rond-point") || "junction".equals(value)) {
            return "CROSSROADS";
        }
        if ("highway".equals(key)) {
            return "STREET";
        }
        if ("place".equals(key)) {
            return SETTLEMENTS.contains(value) ? "CITY" : "NEIGHBORHOOD";
        }
        return "OTHER";
    }

    private static String text(JsonNode node, String key) {
        String value = node.path(key).asText("");
        return value.isBlank() ? null : value;
    }

    private static double round(double value) {
        return Math.round(value * 100) / 100.0;
    }
}
