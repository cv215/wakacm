package com.wakacm.geography;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

public final class GeographyDtos {
    private GeographyDtos() {}

    public record RegionDto(Long id, String name, String capital, List<String> departments) {}

    public record CityDto(Long id, Long regionId, String name, double lat, double lon) {}

    public record NeighborhoodDto(Long id, Long cityId, String name, double lat, double lon) {}

    /** parentId : région pour une ville, ville pour un quartier. */
    public record SavePlace(@NotNull Long parentId, @NotBlank @Size(max = 100) String name,
                            @NotNull Double lat, @NotNull Double lon) {}
}
