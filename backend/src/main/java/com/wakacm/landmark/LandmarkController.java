package com.wakacm.landmark;

import com.wakacm.common.FileStorage;
import com.wakacm.common.GeoUtils;
import com.wakacm.common.PageResponse;
import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.report.Decision;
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
import org.springframework.web.bind.annotation.DeleteMapping;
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
public class LandmarkController {
    private final LandmarkService service;
    private final RateLimiter rateLimiter;

    @GetMapping("/api/v1/landmarks")
    public List<LandmarkDtos.LandmarkDto> inBox(@RequestParam double south, @RequestParam double west,
                                                @RequestParam double north, @RequestParam double east) {
        return service.inBox(new GeoUtils.BoundingBox(south, west, north, east));
    }

    @GetMapping("/api/v1/landmarks/{id}/photo")
    public ResponseEntity<Resource> photo(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        return FileStorage.imageResponse(service.photo(me, id));
    }

    @PostMapping(value = "/api/v1/contributions/{id}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @RequiresFeature(FeatureCode.CONTRIBUTIONS)
    public LandmarkDtos.LandmarkDto contributePhoto(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                                    @RequestPart("file") MultipartFile file) {
        rateLimiter.check("photo", me.id().toString(), 30, Duration.ofHours(1));
        return service.contributePhoto(me.id(), id, file);
    }

    @PostMapping("/api/v1/contributions")
    @ResponseStatus(HttpStatus.CREATED)
    @RequiresFeature(FeatureCode.CONTRIBUTIONS)
    public LandmarkDtos.LandmarkDto contribute(@AuthenticationPrincipal AppPrincipal me,
                                               @Valid @RequestBody LandmarkDtos.Contribution request) {
        rateLimiter.check("contribution", me.id().toString(), 20, Duration.ofHours(1));
        return service.contribute(me.id(), request);
    }

    @GetMapping("/api/v1/contributions")
    @RequiresFeature(FeatureCode.CONTRIBUTIONS)
    public List<LandmarkDtos.LandmarkDto> mine(@AuthenticationPrincipal AppPrincipal me) {
        return service.mine(me.id());
    }

    @GetMapping("/api/v1/admin/contributions")
    @PreAuthorize("hasAnyAuthority('CONTRIBUTIONS_VALIDATE', 'LANDMARKS_MANAGE')")
    public PageResponse<LandmarkDtos.LandmarkDto> list(
            @RequestParam(defaultValue = "PENDING") ContributionStatus status,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return service.byStatus(status, page, size);
    }

    @PutMapping("/api/v1/admin/contributions/{id}")
    @PreAuthorize("hasAuthority('CONTRIBUTIONS_VALIDATE')")
    public LandmarkDtos.LandmarkDto decide(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                           @Valid @RequestBody Decision decision) {
        return service.decide(me, id, decision.approved(), decision.comment());
    }

    /** Demande à l'auteur de corriger son adresse (photo, position, nom…) au lieu de la refuser. */
    @PostMapping("/api/v1/admin/contributions/{id}/fix")
    @PreAuthorize("hasAuthority('CONTRIBUTIONS_VALIDATE')")
    public LandmarkDtos.LandmarkDto requestFix(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                               @Valid @RequestBody LandmarkDtos.FixRequest request) {
        return service.requestFix(me, id, request);
    }

    /** L'auteur envoie sa correction : l'adresse repart en attente d'examen. */
    @PutMapping("/api/v1/contributions/{id}")
    public LandmarkDtos.LandmarkDto correct(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                            @Valid @RequestBody LandmarkDtos.Contribution request) {
        rateLimiter.check("contribution", me.id().toString(), 20, Duration.ofHours(1));
        return service.correct(me.id(), id, request);
    }

    @GetMapping("/api/v1/admin/photos")
    @PreAuthorize("hasAnyAuthority('CONTRIBUTIONS_VALIDATE', 'LANDMARKS_MANAGE')")
    public PageResponse<LandmarkDtos.LandmarkDto> photosToCheck(@RequestParam(defaultValue = "0") int page,
                                                                @RequestParam(defaultValue = "20") int size) {
        return service.photosToCheck(page, size);
    }

    /** approved = false : la photo est supprimée et son auteur reçoit le commentaire. */
    @PutMapping("/api/v1/admin/photos/{id}")
    @PreAuthorize("hasAnyAuthority('CONTRIBUTIONS_VALIDATE', 'LANDMARKS_MANAGE')")
    public LandmarkDtos.LandmarkDto decidePhoto(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                                @Valid @RequestBody Decision decision) {
        return service.decidePhoto(me, id, decision.approved(), decision.comment());
    }

    @PostMapping("/api/v1/admin/landmarks")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('LANDMARKS_MANAGE')")
    public LandmarkDtos.LandmarkDto create(@AuthenticationPrincipal AppPrincipal me,
                                           @Valid @RequestBody LandmarkDtos.SaveLandmark request) {
        return service.save(me, null, request);
    }

    @PutMapping("/api/v1/admin/landmarks/{id}")
    @PreAuthorize("hasAuthority('LANDMARKS_MANAGE')")
    public LandmarkDtos.LandmarkDto update(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                           @Valid @RequestBody LandmarkDtos.SaveLandmark request) {
        return service.save(me, id, request);
    }

    @PostMapping(value = "/api/v1/admin/landmarks/{id}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('LANDMARKS_MANAGE')")
    public LandmarkDtos.LandmarkDto setPhoto(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                             @RequestPart("file") MultipartFile file) {
        return service.setPhoto(me, id, file);
    }

    /** Permet de garder un bon lieu dont la photo ne convient pas. */
    @DeleteMapping("/api/v1/admin/landmarks/{id}/photo")
    @PreAuthorize("hasAnyAuthority('CONTRIBUTIONS_VALIDATE', 'LANDMARKS_MANAGE')")
    public LandmarkDtos.LandmarkDto removePhoto(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        return service.removePhoto(me, id);
    }

    @DeleteMapping("/api/v1/admin/landmarks/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('LANDMARKS_MANAGE')")
    public void delete(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.delete(me, id);
    }
}
