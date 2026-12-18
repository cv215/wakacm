package com.wakacm.report;

import java.util.List;
import org.springframework.stereotype.Component;

@Component
public class ReportMapper {
    public ReportDtos.ReportDto toDto(Report r, List<ReportPhoto> photos) {
        return new ReportDtos.ReportDto(r.getId(), r.getType(), r.getStatus(), r.getDescription(), r.getLatitude(),
                r.getLongitude(), r.getCreatedAt(), r.getExpiresAt(), photos.stream().map(ReportPhoto::getId).toList());
    }

    public ReportDtos.AlertDto toAlert(Report r) {
        return new ReportDtos.AlertDto(r.getId(), r.getType(), r.getLatitude(), r.getLongitude(), r.getValidatedAt());
    }
}
