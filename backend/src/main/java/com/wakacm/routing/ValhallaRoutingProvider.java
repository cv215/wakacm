package com.wakacm.routing;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.wakacm.common.GeoPoint;
import com.wakacm.configuration.WakacmProperties;
import com.wakacm.exception.BusinessException;
import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Valhalla : moteur libre sur données OpenStreetMap. Quatre profils réellement distincts sont utilisés :
 * pedestrian, bicycle, motorcycle et auto. Aucun n'est déduit de l'itinéraire voiture.
 */
@Slf4j
@Component
public class ValhallaRoutingProvider implements RoutingProvider {
    private static final Map<TransportMode, String> COSTING = Map.of(
            TransportMode.WALK, "pedestrian",
            TransportMode.BICYCLE, "bicycle",
            TransportMode.MOTORCYCLE, "motorcycle",
            TransportMode.CAR, "auto");

    private final RestClient client;
    private final String baseUrl;
    private final ObjectMapper json = new ObjectMapper();

    public ValhallaRoutingProvider(RestClient providerRestClient, WakacmProperties properties) {
        this.client = providerRestClient;
        this.baseUrl = properties.routing().valhallaUrl();
    }

    @Override
    public List<ProviderRoute> route(GeoPoint from, GeoPoint to, TransportMode mode, String language,
                                     List<GeoPoint> avoid) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("locations", List.of(from, to));
        body.put("costing", COSTING.get(mode));
        body.put("alternates", 2);
        body.put("units", "kilometers");
        body.put("language", "en".equals(language) ? "en-US" : "fr-FR");
        if (!avoid.isEmpty()) {
            body.put("exclude_locations", avoid);
        }
        JsonNode response;
        try {
            // Corps en octets : la taille est annoncée (Content-Length), ce que tous les serveurs acceptent.
            response = client.post().uri(URI.create(baseUrl + "/route")).contentType(MediaType.APPLICATION_JSON)
                    .body(json.writeValueAsBytes(body)).retrieve().body(JsonNode.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        } catch (HttpClientErrorException.BadRequest e) {
            // 400 : aucun chemin entre les points, point éloigné de toute voie, ou trajet trop long pour le profil.
            throw new BusinessException(HttpStatus.UNPROCESSABLE_ENTITY, "ROUTE_NOT_FOUND");
        } catch (RestClientException e) {
            log.warn("Valhalla indisponible : {}", e.getClass().getSimpleName());
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "ROUTING_UNAVAILABLE");
        }
        List<ProviderRoute> routes = new ArrayList<>();
        routes.add(parse(response.path("trip"), language));
        response.path("alternates").forEach(a -> routes.add(parse(a.path("trip"), language)));
        return routes;
    }

    @Override
    public boolean isAvailable() {
        try {
            client.get().uri(URI.create(baseUrl + "/status")).retrieve().toBodilessEntity();
            return true;
        } catch (RestClientException e) {
            return false;
        }
    }

    private ProviderRoute parse(JsonNode trip, String language) {
        JsonNode leg = trip.path("legs").path(0);
        JsonNode summary = trip.path("summary");
        List<RouteStep> steps = new ArrayList<>();
        for (JsonNode m : leg.path("maneuvers")) {
            String voice = m.path("verbal_pre_transition_instruction").asText(m.path("instruction").asText());
            steps.add(new RouteStep(kind(m.path("type").asInt()),
                    InstructionWording.rewrite(m.path("instruction").asText(), language),
                    meters(m), (int) Math.round(m.path("time").asDouble()), m.path("begin_shape_index").asInt(),
                    InstructionWording.street(m.path("street_names").path(0).asText(null)),
                    InstructionWording.rewrite(voice, language),
                    InstructionWording.rewrite(m.path("verbal_transition_alert_instruction").asText(null), language)));
        }
        return new ProviderRoute(meters(summary), (int) Math.round(summary.path("time").asDouble()),
                leg.path("shape").asText(), steps, summary.path("has_toll").asBoolean(),
                summary.path("has_highway").asBoolean(), summary.path("has_ferry").asBoolean());
    }

    private static int meters(JsonNode node) {
        return (int) Math.round(node.path("length").asDouble() * 1000);
    }

    /** Types de manœuvre documentés par Valhalla. */
    static String kind(int type) {
        return switch (type) {
            case 1, 2, 3 -> "START";
            case 4, 5, 6 -> "ARRIVE";
            case 9, 18, 20, 23, 37 -> "SLIGHT_RIGHT";
            case 10 -> "RIGHT";
            case 11 -> "SHARP_RIGHT";
            case 12, 13 -> "UTURN";
            case 14 -> "SHARP_LEFT";
            case 15 -> "LEFT";
            case 16, 19, 21, 24, 38 -> "SLIGHT_LEFT";
            case 26 -> "ROUNDABOUT";
            case 27 -> "EXIT_ROUNDABOUT";
            case 28, 29 -> "FERRY";
            default -> "STRAIGHT";
        };
    }
}
