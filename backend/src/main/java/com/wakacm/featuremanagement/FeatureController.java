package com.wakacm.featuremanagement;

import com.wakacm.security.AppPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class FeatureController {
    private final FeatureService service;

    @GetMapping("/api/v1/features")
    public FeatureDtos.ActiveFeatures active(@AuthenticationPrincipal AppPrincipal me) {
        return service.activeFor(me);
    }

    @GetMapping("/api/v1/admin/features")
    @PreAuthorize("hasAnyAuthority('FEATURES_MANAGE', 'ANNOUNCEMENTS_MANAGE')")
    public List<FeatureDtos.AdminFeature> list(@AuthenticationPrincipal AppPrincipal me) {
        return service.listForAdmin(me);
    }

    /** Approuver, demander des corrections ou refuser un module présenté (Super Admin). */
    @PostMapping("/api/v1/admin/features/{id}/review")
    @PreAuthorize("hasAuthority('FEATURES_MANAGE')")
    public FeatureDtos.AdminFeature review(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                           @Valid @RequestBody FeatureDtos.Review request) {
        return service.review(me, id, request);
    }

    @PutMapping("/api/v1/admin/features/{id}")
    @PreAuthorize("hasAuthority('FEATURES_MANAGE')")
    public FeatureDtos.AdminFeature update(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                           @Valid @RequestBody FeatureDtos.UpdateFeature request) {
        return service.update(me, id, request);
    }

    @PostMapping("/api/v1/admin/features/{id}/schedule")
    @PreAuthorize("hasAuthority('FEATURES_MANAGE')")
    public FeatureDtos.AdminFeature schedule(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                             @RequestBody FeatureDtos.ScheduleFeature request) {
        return service.schedule(me, id, request);
    }
}
