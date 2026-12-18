package com.wakacm.sharing;

import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class SharingController {
    private final SharingService service;
    private final RateLimiter rateLimiter;

    @PostMapping("/api/v1/trips/{id}/share")
    @ResponseStatus(HttpStatus.CREATED)
    @RequiresFeature(FeatureCode.TRIP_SHARING)
    public SharingDtos.ShareCreated share(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        return service.share(me.id(), id);
    }

    /** Toujours possible, même si la fonctionnalité vient d'être désactivée. */
    @DeleteMapping("/api/v1/trips/{id}/share")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.revoke(me.id(), id);
    }

    @GetMapping("/api/v1/shared-trips/{token}")
    public ResponseEntity<SharingDtos.SharedTrip> view(@PathVariable String token, HttpServletRequest http) {
        rateLimiter.check("shared", http.getRemoteAddr(), 600, Duration.ofMinutes(1));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.view(token));
    }
}
