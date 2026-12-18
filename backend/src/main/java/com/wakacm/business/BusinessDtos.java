package com.wakacm.business;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class BusinessDtos {
    private BusinessDtos() {}

    public record BusinessDto(Long id, String category, String name, String description, String address, String city,
                              String phone, String openingHours, String services, double lat, double lon,
                              Double rating, long reviewCount, List<Long> photoIds) {}

    /** Seul le prénom de l'auteur est affiché. */
    public record ReviewDto(String author, int rating, String comment, Instant createdAt, boolean mine) {}

    public record BusinessDetail(BusinessDto business, List<ReviewDto> reviews) {}

    public record SaveReview(@NotNull @Min(1) @Max(5) Integer rating, @Size(max = 1000) String comment) {}

    public record SaveBusiness(@NotBlank String category, @NotBlank @Size(max = 150) String name,
                               @Size(max = 2000) String description, @Size(max = 255) String address,
                               @Size(max = 100) String city, @Size(max = 30) String phone,
                               @Size(max = 255) String openingHours, @Size(max = 500) String services,
                               @NotNull Double lat, @NotNull Double lon) {}
}
