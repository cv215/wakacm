package com.wakacm.navigation;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class NavigationDtos {
    private NavigationDtos() {}

    public record FavoriteDto(Long id, String label, String detail, double lat, double lon) {}

    public record SaveFavorite(@NotBlank @Size(max = 200) String label, @Size(max = 255) String detail,
                               @NotNull Double lat, @NotNull Double lon) {}

    public record RecordDownload(@NotBlank @Size(max = 120) String name, @NotNull Double south, @NotNull Double west,
                                 @NotNull Double north, @NotNull Double east, @NotNull @Min(1) Integer tileCount) {}
}
