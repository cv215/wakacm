package com.wakacm.proof;

import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequiredArgsConstructor
public class LocationProofController {
    private final LocationProofService service;
    private final RateLimiter rateLimiter;

    @PostMapping(value = "/api/v1/location-proofs", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    @RequiresFeature(FeatureCode.LOCATION_PROOF)
    public LocationProofDtos.Created create(@AuthenticationPrincipal AppPrincipal me, @RequestParam double lat,
                                            @RequestParam double lon, @RequestParam(required = false) Double accuracyM,
                                            @RequestParam(required = false) Boolean mocked,
                                            @RequestParam(defaultValue = "fr") String lang,
                                            @RequestPart("photo") MultipartFile photo) {
        rateLimiter.check("proof", me.id().toString(), 20, Duration.ofHours(1));
        return service.create(me.id(), lat, lon, accuracyM, mocked, photo, lang);
    }

    /** La liste et le retrait restent possibles même fonctionnalité coupée : chacun peut retirer ses liens. */
    @GetMapping("/api/v1/location-proofs")
    public List<LocationProofDtos.Mine> mine(@AuthenticationPrincipal AppPrincipal me) {
        return service.mine(me.id());
    }

    @DeleteMapping("/api/v1/location-proofs/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.revoke(me.id(), id);
    }

    /** Public : le lien suffit. Jamais mis en cache, pour qu'un lien retiré cesse aussitôt de fonctionner. */
    @GetMapping("/api/v1/proofs/{token}")
    public ResponseEntity<LocationProofDtos.View> view(@PathVariable String token, HttpServletRequest http) {
        rateLimiter.check("proof-view", http.getRemoteAddr(), 120, Duration.ofMinutes(1));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.view(token));
    }

    @GetMapping("/api/v1/proofs/{token}/photo")
    public ResponseEntity<Resource> photo(@PathVariable String token, HttpServletRequest http) {
        rateLimiter.check("proof-view", http.getRemoteAddr(), 120, Duration.ofMinutes(1));
        return ResponseEntity.ok().contentType(MediaType.IMAGE_JPEG).cacheControl(CacheControl.noStore())
                .body(service.photo(token));
    }
}
