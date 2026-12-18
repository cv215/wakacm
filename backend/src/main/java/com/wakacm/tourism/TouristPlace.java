package com.wakacm.tourism;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "tourist_places")
@Getter
@Setter
public class TouristPlace extends BaseEntity {
    private String name;
    private String description;
    private String city;
    private double latitude;
    private double longitude;
    private String photoFile;
}
