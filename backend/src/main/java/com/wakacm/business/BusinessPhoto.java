package com.wakacm.business;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "business_photos")
@Getter
@Setter
public class BusinessPhoto extends BaseEntity {
    private Long businessId;
    private String fileName;
}
