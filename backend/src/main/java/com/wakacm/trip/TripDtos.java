package com.wakacm.trip;

import com.wakacm.common.GeoPoint;
import com.wakacm.routing.RouteDtos;
import com.wakacm.routing.TransportMode;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import java.time.Instant;
import java.util.List;

public final class TripDtos {
    private TripDtos() {}

    public record StartTrip(@NotNull Long routeId) {}

    public record Reroute(@NotNull Long routeId, @NotNull @Valid GeoPoint position) {}

    public record Position(@NotNull @Valid GeoPoint position, @NotNull @Min(0) Integer remainingM,
                           @NotNull @Min(0) Integer remainingS) {}

    public record FinishTrip(@NotNull @Min(0) @Max(5_000_000) Integer distanceM, boolean arrived) {}

    public record TripEventDto(String type, Instant at) {}

    public record TripDto(Long id, TransportMode mode, TripStatus status, String origin, String destination,
                          Instant startedAt, Instant endedAt, int distanceM, Long durationS, int rerouteCount) {}

    public record TripDetail(TripDto trip, List<TripEventDto> events, RouteDtos.RouteDto route) {}
}
