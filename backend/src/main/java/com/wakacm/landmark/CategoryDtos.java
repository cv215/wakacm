package com.wakacm.landmark;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class CategoryDtos {
    private CategoryDtos() {}

    /** Icônes que les deux applications savent dessiner. */
    public static final String ICONS = "pin|store|utensils|bed|fuel|hospital|pill|school|graduation|landmark|building"
            + "|cart|bag|wrench|camera|castle|signpost|heart|star|users|car|bike|phone|activity";

    public record CategoryDto(Long id, String code, String labelFr, String labelEn, String icon, boolean custom,
                              boolean active, long places) {}

    public record Edit(@NotBlank @Size(max = 60) String labelFr, @NotBlank @Size(max = 60) String labelEn,
                       @NotBlank @Pattern(regexp = ICONS) String icon, Boolean active) {}
}
