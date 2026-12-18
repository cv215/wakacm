package com.wakacm.auth;

import com.wakacm.user.UserDtos;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class AuthDtos {
    private AuthDtos() {}

    public record Register(
            @NotBlank @Size(max = 80) String firstName,
            @NotBlank @Size(max = 80) String lastName,
            @NotBlank @Pattern(regexp = UserDtos.PHONE) String phone,
            @NotBlank @Email @Size(max = 190) String email,
            @NotBlank @Pattern(regexp = UserDtos.PASSWORD) String password,
            @Pattern(regexp = "fr|en") String language) {}

    public record Login(@NotBlank @Email String email, @NotBlank String password) {}

    public record ForgotPassword(@NotBlank @Email String email) {}

    public record ResetCode(@NotBlank @Email String email, @NotBlank @Pattern(regexp = "\\d{6}") String code) {}

    public record ResetPassword(@NotBlank @Email String email, @NotBlank @Pattern(regexp = "\\d{6}") String code,
                                @NotBlank @Pattern(regexp = UserDtos.PASSWORD) String password) {}

    /** Compte visé : plusieurs comptes peuvent être ouverts à la fois dans le même navigateur. */
    public record Account(Long accountId) {}

    public record TokenResponse(String accessToken, long expiresIn, UserDtos.Profile user) {}
}
