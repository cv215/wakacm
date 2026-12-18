package com.wakacm.navigation;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "favorite_places")
@Getter
@Setter
public class FavoritePlace extends BaseEntity {
    private Long userId;
    private String label;
    private String detail;
    private double latitude;
    private double longitude;
}
