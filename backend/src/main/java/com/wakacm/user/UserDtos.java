package com.wakacm.user;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.List;

public final class UserDtos {
    public static final String PHONE = "^\\+?[0-9]{8,15}$";
    /** 10 caractères minimum, au moins une lettre et un chiffre ; 72 octets maximum (limite BCrypt). */
    public static final String PASSWORD = "^(?=.*\\p{L})(?=.*\\d).{10,72}$";

    private UserDtos() {}

    public record Profile(Long id, String firstName, String lastName, String phone, String email, String role,
                          List<String> permissions, boolean mustChangePassword, String language, String theme,
                          Integer historyRetentionDays, Instant createdAt) {}

    public record UpdateProfile(
            @NotBlank @Size(max = 80) String firstName,
            @NotBlank @Size(max = 80) String lastName,
            @Pattern(regexp = PHONE) String phone,
            @NotBlank @Pattern(regexp = "fr|en") String language,
            @NotBlank @Pattern(regexp = "light|dark") String theme,
            @Min(1) @Max(3650) Integer historyRetentionDays) {}

    public record ChangePassword(@NotBlank String currentPassword,
                                 @NotBlank @Pattern(regexp = PASSWORD) String newPassword) {}

    public record DeleteAccount(@NotBlank String password) {}

    public record SessionDto(Long id, String userAgent, Instant createdAt, Instant lastUsedAt, boolean current) {}
}
