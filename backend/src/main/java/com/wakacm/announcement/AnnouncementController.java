package com.wakacm.announcement;

import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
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
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequiredArgsConstructor
public class AnnouncementController {
    private static final String MANAGE = "hasAnyAuthority('ANNOUNCEMENTS_MANAGE', 'FEATURES_MANAGE')";

    private final AnnouncementService service;
    private final RateLimiter rateLimiter;

    @GetMapping("/api/v1/admin/announcements")
    @PreAuthorize(MANAGE)
    public List<AnnouncementDtos.Admin> list() {
        return service.listForAdmin();
    }

    @PutMapping("/api/v1/admin/announcements/{code}")
    @PreAuthorize(MANAGE)
    public AnnouncementDtos.Admin save(@AuthenticationPrincipal AppPrincipal me, @PathVariable FeatureCode code,
                                       @Valid @RequestBody AnnouncementDtos.Edit edit) {
        return service.save(me, code, edit);
    }

    @PostMapping(value = "/api/v1/admin/announcements/{code}/video", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize(MANAGE)
    public AnnouncementDtos.Admin video(@AuthenticationPrincipal AppPrincipal me, @PathVariable FeatureCode code,
                                        @RequestPart("file") MultipartFile file) {
        rateLimiter.check("announcement-video", me.id().toString(), 20, Duration.ofHours(1));
        return service.video(me, code, file);
    }

    @DeleteMapping("/api/v1/admin/announcements/{code}/video")
    @PreAuthorize(MANAGE)
    public AnnouncementDtos.Admin removeVideo(@AuthenticationPrincipal AppPrincipal me,
                                              @PathVariable FeatureCode code) {
        return service.removeVideo(me, code);
    }

    @PostMapping("/api/v1/admin/announcements/{code}/publish")
    @PreAuthorize(MANAGE)
    public AnnouncementDtos.Admin publish(@AuthenticationPrincipal AppPrincipal me, @PathVariable FeatureCode code) {
        return service.publish(me, code);
    }

    @DeleteMapping("/api/v1/admin/announcements/{code}")
    @PreAuthorize(MANAGE)
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AppPrincipal me, @PathVariable FeatureCode code) {
        service.delete(me, code);
    }

    @GetMapping("/api/v1/announcements/pending")
    public List<AnnouncementDtos.View> pending(@AuthenticationPrincipal AppPrincipal me) {
        return service.pending(me);
    }

    @GetMapping("/api/v1/announcements")
    public List<AnnouncementDtos.View> recent(@AuthenticationPrincipal AppPrincipal me) {
        return service.recent(me);
    }

    @GetMapping("/api/v1/announcements/{id}")
    public AnnouncementDtos.View get(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        return service.get(me, id);
    }

    @PostMapping("/api/v1/announcements/{id}/seen")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void seen(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.seen(me, id);
    }

    /** Lecture par morceaux (en-tête Range) gérée par Spring : la vidéo démarre sans tout télécharger. */
    @GetMapping("/api/v1/announcements/{id}/video")
    public ResponseEntity<Resource> video(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        AnnouncementService.Video video = service.video(me, id);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(video.type()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePrivate()).body(video.content());
    }
}
