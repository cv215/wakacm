package com.wakacm.administration;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "admin_logs")
@Getter
@Setter
public class AdminLog extends BaseEntity {
    private Long actorId;
    private String actorEmail;
    private String action;
    private String target;
    private String detail;
}
