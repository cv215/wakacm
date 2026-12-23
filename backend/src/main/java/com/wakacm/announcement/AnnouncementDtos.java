package com.wakacm.announcement;

import com.wakacm.featuremanagement.FeatureCode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Instant;

public final class AnnouncementDtos {
    private AnnouncementDtos() {}

    /** Textes saisis par l'administration, dans les deux langues de l'application. */
    public record Edit(@NotBlank @Size(max = 120) String titleFr, @NotBlank @Size(max = 120) String titleEn,
                       @NotBlank @Size(max = 600) String benefitFr, @NotBlank @Size(max = 600) String benefitEn,
                       @NotBlank @Size(max = 1200) String howToFr, @NotBlank @Size(max = 1200) String howToEn) {}

    /**
     * @param ready     publication demandée
     * @param published notification envoyée et annonce visible (sinon : en attente de l'activation)
     */
    public record Admin(Long id, FeatureCode code, String titleFr, String titleEn, String benefitFr, String benefitEn,
                        String howToFr, String howToEn, boolean hasVideo, String videoType, boolean ready,
                        Instant publishedAt, Instant updatedAt, long views) {}

    /** Ce que voient les utilisateurs ; les deux langues, l'application affiche celle de la personne. */
    public record View(Long id, FeatureCode code, String titleFr, String titleEn, String benefitFr, String benefitEn,
                       String howToFr, String howToEn, boolean hasVideo, Instant publishedAt) {}
}
