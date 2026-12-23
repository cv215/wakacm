package com.wakacm.landmark;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/**
 * Catégorie de lieu. Celles d'origine sont traduites par les applications ; celles ajoutées par l'administration
 * (custom) portent leurs libellés FR/EN et leur icône. Une catégorie retirée (inactive) n'est plus proposée, mais les
 * lieux qui l'utilisent la gardent.
 */
@Entity
@Table(name = "landmark_categories")
@Getter
@Setter
public class LandmarkCategory {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String code;
    private String labelFr;
    private String labelEn;
    private String icon;
    private boolean active = true;
    private boolean custom;
}
