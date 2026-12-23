package com.wakacm.monitoring;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class ErrorDtos {
    private ErrorDtos() {}

    /**
     * Panne signalée par le site ou l'application mobile.
     *
     * @param kind     type de l'erreur (TypeError, StateError…)
     * @param detail   pile d'appels, tronquée côté serveur
     * @param path     écran ou adresse où elle s'est produite
     * @param platform navigateur ou modèle du téléphone
     */
    public record ClientError(@NotBlank @Pattern(regexp = "WEB|MOBILE") String source,
                              @NotBlank @Size(max = 200) String kind,
                              @Size(max = 2000) String message,
                              @Size(max = 20000) String detail,
                              @Size(max = 300) String path,
                              @Size(max = 40) String appVersion,
                              @Size(max = 160) String platform) {}

    public record ErrorDto(long id, String source, String kind, String message, String detail, String path,
                           String appVersion, String platform, int occurrences, Instant firstSeen, Instant lastSeen,
                           boolean resolved) {}

    public record Summary(long open, long last24h) {}
}
