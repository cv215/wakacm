package com.wakacm.business;

import com.wakacm.common.FileStorage;
import com.wakacm.common.PageResponse;
import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.validation.Valid;
import java.time.Duration;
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
public class BusinessController {
    private final BusinessService service;
    private final RateLimiter rateLimiter;

    @GetMapping("/api/v1/businesses")
    @RequiresFeature(FeatureCode.BUSINESSES)
    public PageResponse<BusinessDtos.BusinessDto> list(@RequestParam(required = false) String category,
                                                       @RequestParam(defaultValue = "0") int page,
                                                       @RequestParam(defaultValue = "20") int size) {
        return service.list(category, page, size);
    }

    @GetMapping("/api/v1/businesses/{id}")
    @RequiresFeature(FeatureCode.BUSINESSES)
    public BusinessDtos.BusinessDetail get(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        return service.get(me.id(), id);
    }

    @PutMapping("/api/v1/businesses/{id}/review")
    @RequiresFeature(FeatureCode.BUSINESSES)
    public BusinessDtos.BusinessDetail review(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                              @Valid @RequestBody BusinessDtos.SaveReview request) {
        rateLimiter.check("review", me.id().toString(), 20, Duration.ofHours(1));
        return service.review(me.id(), id, request);
    }

    @GetMapping("/api/v1/businesses/{id}/photos/{photoId}")
    @RequiresFeature(FeatureCode.BUSINESSES)
    public ResponseEntity<Resource> photo(@PathVariable Long id, @PathVariable Long photoId) {
        return FileStorage.imageResponse(service.photo(id, photoId));
    }

    @PostMapping("/api/v1/admin/businesses")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('BUSINESSES_MANAGE')")
    public BusinessDtos.BusinessDto create(@AuthenticationPrincipal AppPrincipal me,
                                           @Valid @RequestBody BusinessDtos.SaveBusiness request) {
        return service.save(me, null, request);
    }

    @PutMapping("/api/v1/admin/businesses/{id}")
    @PreAuthorize("hasAuthority('BUSINESSES_MANAGE')")
    public BusinessDtos.BusinessDto update(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                           @Valid @RequestBody BusinessDtos.SaveBusiness request) {
        return service.save(me, id, request);
    }

    @DeleteMapping("/api/v1/admin/businesses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('BUSINESSES_MANAGE')")
    public void delete(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.delete(me, id);
    }

    @PostMapping(value = "/api/v1/admin/businesses/{id}/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('BUSINESSES_MANAGE')")
    public BusinessDtos.BusinessDto addPhoto(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                             @RequestPart("file") MultipartFile file) {
        return service.addPhoto(me, id, file);
    }
}
