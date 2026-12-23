package com.wakacm.proof;

import java.time.Instant;

public final class LocationProofDtos {
    private LocationProofDtos() {}

    /** Le jeton n'est rendu qu'une fois : seule son empreinte est gardée. */
    public record Created(Long id, String token, String url, Instant expiresAt) {}

    /**
     * Ce que voit l'administrateur qui ouvre le lien.
     *
     * @param reference code court à noter dans un dossier (début de l'empreinte du jeton)
     * @param takenAt   heure du serveur à la réception de la photo et de la position
     */
    public record View(String reference, String person, double lat, double lon, double accuracyM, Boolean mocked,
                       String address, Instant takenAt, Instant expiresAt, int views) {}

    /** Preuves de la personne, pour savoir qui les a ouvertes et pouvoir les retirer. */
    public record Mine(Long id, double lat, double lon, double accuracyM, String address, Instant takenAt,
                       Instant expiresAt, boolean active, int views, Instant lastViewedAt) {}
}
