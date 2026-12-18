package com.wakacm.report;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "report_photos")
@Getter
@Setter
public class ReportPhoto extends BaseEntity {
    private Long reportId;
    private String fileName;
}
