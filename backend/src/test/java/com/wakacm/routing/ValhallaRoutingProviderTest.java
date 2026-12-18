package com.wakacm.routing;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpServer;
import com.wakacm.common.GeoPoint;
import com.wakacm.configuration.WakacmProperties;
import com.wakacm.exception.BusinessException;
import java.io.IOException;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.web.client.RestClient;

/** Utilise une réponse au format du service Valhalla public (Yaoundé, profil moto). */
class ValhallaRoutingProviderTest {
    private final AtomicReference<JsonNode> lastRequest = new AtomicReference<>();
    private final AtomicReference<String> contentLength = new AtomicReference<>();
    private int status = 200;
    private HttpServer server;
    private ValhallaRoutingProvider provider;

    @BeforeEach
    void start() throws IOException {
        byte[] body;
        try (InputStream in = getClass().getResourceAsStream("/valhalla-moto-yaounde.json")) {
            body = in.readAllBytes();
        }
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/route", exchange -> {
            contentLength.set(exchange.getRequestHeaders().getFirst("Content-Length"));
            lastRequest.set(new ObjectMapper().readTree(exchange.getRequestBody()));
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.start();
        provider = new ValhallaRoutingProvider(RestClient.create(), new WakacmProperties(null, false, List.of(), "",
                "", "", null, new WakacmProperties.Routing("http://127.0.0.1:" + server.getAddress().getPort()),
                null, null, "test"));
    }

    @AfterEach
    void stop() {
        server.stop(0);
    }

    private List<ProviderRoute> route(TransportMode mode, List<GeoPoint> avoid) {
        return provider.route(new GeoPoint(3.8935, 11.5094), new GeoPoint(3.862, 11.514), mode, "fr", avoid);
    }

    @Test
    void parsesMainRouteAndAlternatives() {
        List<ProviderRoute> routes = route(TransportMode.MOTORCYCLE, List.of());
        assertThat(routes).hasSize(2);
        ProviderRoute main = routes.get(0);
        assertThat(main.distanceM()).isEqualTo(4423);
        assertThat(main.durationS()).isEqualTo(682);
        assertThat(main.steps()).extracting(RouteStep::kind).startsWith("START", "LEFT", "ROUNDABOUT", "EXIT_ROUNDABOUT")
                .endsWith("ARRIVE");
        assertThat(main.steps().get(1).street()).isEqualTo("Rue Joseph Mballa Eloumdem");
    }

    @ParameterizedTest
    @CsvSource({"WALK,pedestrian", "BICYCLE,bicycle", "MOTORCYCLE,motorcycle", "CAR,auto"})
    void everyModeUsesItsOwnProfile(TransportMode mode, String costing) {
        route(mode, List.of());
        assertThat(lastRequest.get().path("costing").asText()).isEqualTo(costing);
        assertThat(contentLength.get()).isNotNull();
    }

    @Test
    void transmitsBlockedPoints() {
        route(TransportMode.CAR, List.of(new GeoPoint(3.88, 11.51)));
        assertThat(lastRequest.get().path("exclude_locations").path(0).path("lat").asDouble()).isEqualTo(3.88);
    }

    @Test
    void noRouteAndOutageAreDistinguished() {
        status = 400;
        assertThatThrownBy(() -> route(TransportMode.CAR, List.of())).isInstanceOf(BusinessException.class)
                .hasMessage("ROUTE_NOT_FOUND");
        status = 503;
        assertThatThrownBy(() -> route(TransportMode.CAR, List.of())).hasMessage("ROUTING_UNAVAILABLE");
    }
}
