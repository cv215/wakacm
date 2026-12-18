package com.wakacm.report;

import com.wakacm.administration.AdminLogService;
import com.wakacm.common.FileStorage;
import com.wakacm.common.GeoUtils;
import com.wakacm.common.PageResponse;
import com.wakacm.configuration.ApplicationSettingService;
import com.wakacm.exception.BusinessException;
import com.wakacm.notification.NotificationService;
import com.wakacm.notification.NotificationType;
import com.wakacm.security.AppPrincipal;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class ReportService {
    private static final int MAX_PHOTOS = 3;

    private final ReportRepository reports;
    private final ReportPhotoRepository photos;
    private final ReportValidationRepository validations;
    private final ReportMapper mapper;
    private final FileStorage storage;
    private final NotificationService notifications;
    private final ApplicationSettingService settings;
    private final AdminLogService adminLog;

    @Transactional
    public ReportDtos.ReportDto create(Long userId, ReportDtos.CreateReport request) {
        if (!GeoUtils.CAMEROON.contains(request.lat(), request.lon())) {
            throw BusinessException.badRequest("OUTSIDE_COVERAGE");
        }
        Report report = new Report();
        report.setUserId(userId);
        report.setType(request.type());
        report.setStatus(ReportStatus.PENDING);
        report.setDescription(request.description());
        report.setLatitude(request.lat());
        report.setLongitude(request.lon());
        return mapper.toDto(reports.save(report), List.of());
    }

    @Transactional
    public ReportDtos.ReportDto addPhoto(Long userId, Long reportId, MultipartFile file) {
        Report report = reports.findById(reportId).filter(r -> r.getUserId().equals(userId))
                .orElseThrow(() -> BusinessException.notFound("REPORT_NOT_FOUND"));
        if (report.getStatus() != ReportStatus.PENDING) {
            throw BusinessException.conflict("ALREADY_PROCESSED");
        }
        if (photos.countByReportId(reportId) >= MAX_PHOTOS) {
            throw BusinessException.badRequest("TOO_MANY_PHOTOS");
        }
        ReportPhoto photo = new ReportPhoto();
        photo.setReportId(reportId);
        photo.setFileName(storage.storeImage(file));
        photos.save(photo);
        return toDto(report);
    }

    @Transactional(readOnly = true)
    public PageResponse<ReportDtos.ReportDto> mine(Long userId, int page, int size) {
        return PageResponse.of(reports.findByUserIdOrderByIdDesc(userId, PageResponse.request(page, size)),
                this::toDto);
    }

    @Transactional(readOnly = true)
    public ReportDtos.ReportDto get(AppPrincipal me, Long id) {
        return toDto(loadVisible(me, id));
    }

    @Transactional(readOnly = true)
    public Resource photo(AppPrincipal me, Long reportId, Long photoId) {
        loadVisible(me, reportId);
        return photos.findById(photoId).filter(p -> p.getReportId().equals(reportId))
                .map(p -> storage.load(p.getFileName()))
                .orElseThrow(() -> BusinessException.notFound("PHOTO_NOT_FOUND"));
    }

    @Transactional(readOnly = true)
    public List<ReportDtos.AlertDto> activeAlerts(GeoUtils.BoundingBox box) {
        return reports.findActiveInBox(box.south(), box.west(), box.north(), box.east(), Instant.now()).stream()
                .map(mapper::toAlert).toList();
    }

    @Transactional(readOnly = true)
    public PageResponse<ReportDtos.ReportDto> byStatus(ReportStatus status, int page, int size) {
        return PageResponse.of(reports.findByStatusOrderByIdDesc(status, PageResponse.request(page, size)),
                this::toDto);
    }

    @Transactional
    public ReportDtos.ReportDto decide(AppPrincipal actor, Long id, Decision decision) {
        Report report = reports.findById(id).orElseThrow(() -> BusinessException.notFound("REPORT_NOT_FOUND"));
        if (report.getStatus() != ReportStatus.PENDING) {
            throw BusinessException.conflict("ALREADY_PROCESSED");
        }
        boolean approved = decision.approved();
        report.setStatus(approved ? ReportStatus.VALIDATED : ReportStatus.REJECTED);
        if (approved) {
            Instant now = Instant.now();
            report.setValidatedAt(now);
            report.setExpiresAt(report.getType().isAlert() ? now.plus(lifetime(report.getType())) : null);
        }
        ReportValidation validation = new ReportValidation();
        validation.setReportId(id);
        validation.setValidatorId(actor.id());
        validation.setDecision(report.getStatus());
        validation.setComment(decision.comment());
        validations.save(validation);
        notifications.notify(report.getUserId(),
                approved ? NotificationType.REPORT_VALIDATED : NotificationType.REPORT_REJECTED,
                report.getType().name(), decision.comment());
        adminLog.record(actor, approved ? "REPORT_VALIDATED" : "REPORT_REJECTED", "report:" + id,
                report.getType().name());
        return toDto(report);
    }

    /** Met fin à une alerte avant son échéance (route rouverte, accident dégagé...). */
    @Transactional
    public ReportDtos.ReportDto close(AppPrincipal actor, Long id) {
        Report report = reports.findById(id).filter(r -> r.getStatus() == ReportStatus.VALIDATED)
                .orElseThrow(() -> BusinessException.notFound("REPORT_NOT_FOUND"));
        report.setExpiresAt(Instant.now());
        adminLog.record(actor, "ALERT_CLOSED", "report:" + id, report.getType().name());
        return toDto(report);
    }

    /** Supprime du disque les photos d'un compte sur le point d'être effacé. */
    public void deletePhotosOf(Long userId) {
        photos.findByAuthor(userId).forEach(p -> storage.delete(p.getFileName()));
    }

    private Duration lifetime(ReportType type) {
        return switch (type) {
            case TRAFFIC_JAM -> Duration.ofHours(settings.getInt("alerts.traffic.hours", 2));
            case ACCIDENT -> Duration.ofHours(settings.getInt("alerts.accident.hours", 6));
            default -> Duration.ofDays(settings.getInt("alerts.road.days", 30));
        };
    }

    private Report loadVisible(AppPrincipal me, Long id) {
        return reports.findById(id)
                .filter(r -> r.getUserId().equals(me.id()) || me.permissions().contains("REPORTS_VALIDATE"))
                .orElseThrow(() -> BusinessException.notFound("REPORT_NOT_FOUND"));
    }

    private ReportDtos.ReportDto toDto(Report report) {
        return mapper.toDto(report, photos.findByReportId(report.getId()));
    }
}
