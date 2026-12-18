package com.wakacm.report;

import com.wakacm.common.FileStorage;
import com.wakacm.common.GeoUtils;
import com.wakacm.common.PageResponse;
import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequiredArgsConstructor
public class ReportController {
    private final ReportService service;
    private final RateLimiter rateLimiter;

    @PostMapping("/api/v1/reports")
    @ResponseStatus(HttpStatus.CREATED)
    @RequiresFeature(FeatureCode.REPORTS)
    public ReportDtos.ReportDto create(@AuthenticationPrincipal AppPrincipal me,
                                       @Valid @RequestBody ReportDtos.CreateReport request) {
        rateLimiter.check("report", me.id().toString(), 20, Duration.ofHours(1));
        return service.create(me.id(), request);
    }

    @PostMapping(value = "/api/v1/reports/{id}/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @RequiresFeature(FeatureCode.REPORTS)
    public ReportDtos.ReportDto addPhoto(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                         @RequestPart("file") MultipartFile file) {
        rateLimiter.check("photo", me.id().toString(), 30, Duration.ofHours(1));
        return service.addPhoto(me.id(), id, file);
    }

    @GetMapping("/api/v1/reports")
    @RequiresFeature(FeatureCode.REPORTS)
    public PageResponse<ReportDtos.ReportDto> mine(@AuthenticationPrincipal AppPrincipal me,
                                                   @RequestParam(defaultValue = "0") int page,
                                                   @RequestParam(defaultValue = "20") int size) {
        return service.mine(me.id(), page, size);
    }

    @GetMapping("/api/v1/reports/{id}")
    public ReportDtos.ReportDto get(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        return service.get(me, id);
    }

    @GetMapping("/api/v1/reports/{id}/photos/{photoId}")
    public ResponseEntity<Resource> photo(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                          @PathVariable Long photoId) {
        return FileStorage.imageResponse(service.photo(me, id, photoId));
    }

    /** Alertes actives et validées dans la zone affichée. */
    @GetMapping("/api/v1/alerts")
    @RequiresFeature(FeatureCode.REPORTS)
    public List<ReportDtos.AlertDto> alerts(@RequestParam double south, @RequestParam double west,
                                            @RequestParam double north, @RequestParam double east) {
        return service.activeAlerts(new GeoUtils.BoundingBox(south, west, north, east));
    }

    @GetMapping("/api/v1/admin/reports")
    @PreAuthorize("hasAuthority('REPORTS_VALIDATE')")
    public PageResponse<ReportDtos.ReportDto> list(@RequestParam(defaultValue = "PENDING") ReportStatus status,
                                                   @RequestParam(defaultValue = "0") int page,
                                                   @RequestParam(defaultValue = "20") int size) {
        return service.byStatus(status, page, size);
    }

    @PutMapping("/api/v1/admin/reports/{id}")
    @PreAuthorize("hasAuthority('REPORTS_VALIDATE')")
    public ReportDtos.ReportDto decide(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                       @Valid @RequestBody Decision decision) {
        return service.decide(me, id, decision);
    }

    @PostMapping("/api/v1/admin/reports/{id}/close")
    @PreAuthorize("hasAuthority('REPORTS_VALIDATE')")
    public ReportDtos.ReportDto close(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        return service.close(me, id);
    }
}
