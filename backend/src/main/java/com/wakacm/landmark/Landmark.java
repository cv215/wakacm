package com.wakacm.landmark;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.CollectionTable;
import jakarta.persistence.Column;
import jakarta.persistence.ElementCollection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.LocalTime;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "landmarks")
@Getter
@Setter
public class Landmark extends BaseEntity {
    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "category_id")
    private LandmarkCategory category;

    private String name;
    private String description;
    private String city;
    private String neighborhood;
    /** Autre nom du quartier ou secteur, donné par l'auteur. */
    private String sector;
    /** Unique parmi les lieux proposés ou publiés ; vide pour un lieu refusé. */
    private String addressKey;
    private double latitude;
    private double longitude;
    /** Précision du GPS en mètres, si l'auteur a été localisé sur place. */
    @Column(name = "accuracy_m")
    private Double accuracyM;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private ContributionStatus status;

    private Long createdBy;
    private String photoFile;
    /** Vrai une fois la photo acceptée par un administrateur ; une nouvelle photo de l'auteur repasse à faux. */
    private boolean photoChecked;

    /** Problèmes à corriger signalés par l'examen (PHOTO, POSITION, NAME…), séparés par des virgules. */
    private String fixIssues;

    /** Message de l'examinateur qui accompagne la demande de correction. */
    private String fixComment;

    /**
     * Heures d'ouverture et de fermeture, à l'heure du Cameroun ; vides pour un domicile. Égales : ouvert 24 h/24.
     * Fermeture avant l'ouverture : le lieu ferme après minuit.
     */
    private LocalTime openingTime;
    private LocalTime closingTime;

    /** Appellations populaires : la recherche les reconnaît au même titre que le nom officiel. */
    @ElementCollection
    @CollectionTable(name = "local_place_names", joinColumns = @JoinColumn(name = "landmark_id"))
    @Column(name = "name")
    private Set<String> localNames = new LinkedHashSet<>();

    /** Adresse à donner aux visiteurs : « Chez Talla, Ngousso, Ébang, Yaoundé ». La recherche la reconnaît telle quelle. */
    public String address() {
        Set<String> seen = new LinkedHashSet<>();
        return Stream.of(name, neighborhood, sector, city).filter(part -> part != null && !part.isBlank())
                .filter(part -> seen.add(String.join(" ", AddressKey.words(part)))).collect(Collectors.joining(", "));
    }

    /** Adresse de la photo dans l'API ; elle change avec la photo, pour que le navigateur n'affiche pas l'ancienne. */
    public String photoPath() {
        return photoFile == null ? null : "/landmarks/" + getId() + "/photo?v=" + photoFile.substring(0, 8);
    }
}
