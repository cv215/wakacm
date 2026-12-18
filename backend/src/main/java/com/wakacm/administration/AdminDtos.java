package com.wakacm.administration;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.time.Instant;
import java.util.List;
import java.util.Set;

public final class AdminDtos {
    private AdminDtos() {}

    public record LogDto(Long id, String actor, String action, String target, String detail, Instant createdAt) {}

    public record UserRow(Long id, String firstName, String lastName, String email, String phone, String role,
                          boolean enabled, Instant createdAt, Instant lastLoginAt) {}

    public record UpdateUserStatus(@NotNull Boolean enabled) {}

    public record UpdateUserRole(@NotBlank @Pattern(regexp = "USER|ADMIN") String role) {}

    public record UpdatePermissions(@NotNull Set<String> permissions) {}

    public record SettingDto(String key, int value, String description) {}

    public record UpdateSetting(@NotNull Integer value) {}

    public record ComponentStatus(String name, boolean up, long latencyMs) {}

    public record SystemStatus(List<ComponentStatus> components, boolean mailConfigured, long usedMemoryMb,
                               long maxMemoryMb, long uptimeSeconds) {}
}
