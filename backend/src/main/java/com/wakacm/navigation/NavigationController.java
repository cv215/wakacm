package com.wakacm.navigation;

import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class NavigationController {
    private final NavigationService service;

    @GetMapping("/api/v1/favorites")
    @RequiresFeature(FeatureCode.FAVORITES)
    public List<NavigationDtos.FavoriteDto> favorites(@AuthenticationPrincipal AppPrincipal me) {
        return service.favorites(me.id());
    }

    @PostMapping("/api/v1/favorites")
    @ResponseStatus(HttpStatus.CREATED)
    @RequiresFeature(FeatureCode.FAVORITES)
    public NavigationDtos.FavoriteDto add(@AuthenticationPrincipal AppPrincipal me,
                                          @Valid @RequestBody NavigationDtos.SaveFavorite request) {
        return service.addFavorite(me.id(), request);
    }

    @DeleteMapping("/api/v1/favorites/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @RequiresFeature(FeatureCode.FAVORITES)
    public void delete(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.deleteFavorite(me.id(), id);
    }

    @PostMapping("/api/v1/offline-maps")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @RequiresFeature(FeatureCode.OFFLINE_MAPS)
    public void recordDownload(@AuthenticationPrincipal AppPrincipal me,
                               @Valid @RequestBody NavigationDtos.RecordDownload request) {
        service.recordDownload(me.id(), request);
    }
}
