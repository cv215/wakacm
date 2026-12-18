package com.wakacm.tourism;

import com.wakacm.common.FileStorage;
import com.wakacm.common.PageResponse;
import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import jakarta.validation.Valid;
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
public class TourismController {
    private final TourismService service;

    @GetMapping("/api/v1/tourist-places")
    @RequiresFeature(FeatureCode.TOURISM)
    public PageResponse<TourismDtos.TouristPlaceDto> list(@RequestParam(defaultValue = "0") int page,
                                                          @RequestParam(defaultValue = "20") int size) {
        return service.list(page, size);
    }

    @GetMapping("/api/v1/tourist-places/{id}/photo")
    @RequiresFeature(FeatureCode.TOURISM)
    public ResponseEntity<Resource> photo(@PathVariable Long id) {
        return FileStorage.imageResponse(service.photo(id));
    }

    @PostMapping("/api/v1/admin/tourist-places")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('BUSINESSES_MANAGE')")
    public TourismDtos.TouristPlaceDto create(@AuthenticationPrincipal AppPrincipal me,
                                              @Valid @RequestBody TourismDtos.SaveTouristPlace request) {
        return service.save(me, null, request);
    }

    @PutMapping("/api/v1/admin/tourist-places/{id}")
    @PreAuthorize("hasAuthority('BUSINESSES_MANAGE')")
    public TourismDtos.TouristPlaceDto update(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                              @Valid @RequestBody TourismDtos.SaveTouristPlace request) {
        return service.save(me, id, request);
    }

    @PostMapping(value = "/api/v1/admin/tourist-places/{id}/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAuthority('BUSINESSES_MANAGE')")
    public TourismDtos.TouristPlaceDto setPhoto(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                                @RequestPart("file") MultipartFile file) {
        return service.setPhoto(me, id, file);
    }

    @DeleteMapping("/api/v1/admin/tourist-places/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('BUSINESSES_MANAGE')")
    public void delete(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.delete(me, id);
    }
}
