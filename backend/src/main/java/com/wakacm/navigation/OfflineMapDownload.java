package com.wakacm.navigation;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

/** Trace d'une zone téléchargée. Les tuiles elles-mêmes restent dans le navigateur de l'appareil. */
@Entity
@Table(name = "offline_map_downloads")
@Getter
@Setter
public class OfflineMapDownload extends BaseEntity {
    private Long userId;
    private String name;
    private double south;
    private double west;
    private double north;
    private double east;
    private int tileCount;
}
