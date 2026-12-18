package com.wakacm.tourism;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class TourismDtos {
    private TourismDtos() {}

    public record TouristPlaceDto(Long id, String name, String description, String city, double lat, double lon,
                                  boolean hasPhoto) {}

    public record SaveTouristPlace(@NotBlank @Size(max = 150) String name,
                                   @NotBlank @Size(max = 2000) String description, @Size(max = 100) String city,
                                   @NotNull Double lat, @NotNull Double lon) {}
}
