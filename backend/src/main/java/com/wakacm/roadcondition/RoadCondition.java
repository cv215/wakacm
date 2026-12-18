package com.wakacm.roadcondition;

import com.wakacm.common.BaseEntity;
import com.wakacm.landmark.ContributionStatus;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

@Entity
@Table(name = "road_conditions")
@Getter
@Setter
public class RoadCondition extends BaseEntity {
    private Long userId;
    private String roadName;
    private int rating;
    private String comment;
    private double latitude;
    private double longitude;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private ContributionStatus status;
}
