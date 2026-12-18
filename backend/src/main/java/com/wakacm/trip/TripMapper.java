package com.wakacm.trip;

import java.time.Duration;
import org.springframework.stereotype.Component;

@Component
public class TripMapper {
    public TripDtos.TripDto toDto(Trip t) {
        Long duration = t.getEndedAt() == null ? null : Duration.between(t.getStartedAt(), t.getEndedAt()).toSeconds();
        return new TripDtos.TripDto(t.getId(), t.getMode(), t.getStatus(), t.getOriginLabel(),
                t.getDestinationLabel(), t.getStartedAt(), t.getEndedAt(), t.getDistanceM(), duration,
                t.getRerouteCount());
    }
}
