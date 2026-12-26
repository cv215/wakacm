package com.wakacm.proof.kifaa;

import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** Livraison KIFAA : le livreur connecté partage son arrivée (position + photo du lieu). */
@RestController
@RequiredArgsConstructor
public class KifaaArrivalController {
    private final KifaaArrivalService service;
    private final RateLimiter rateLimiter;

    public record CheckBody(String requestToken) {}

    @PostMapping("/api/v1/kifaa/arrival-requests/check")
    @RequiresFeature(FeatureCode.LOCATION_PROOF)
    public KifaaArrivalService.RequestInfo check(@AuthenticationPrincipal AppPrincipal me, @RequestBody CheckBody body) {
        rateLimiter.check("kifaa-check", me.id().toString(), 60, Duration.ofHours(1));
        return service.check(body == null ? null : body.requestToken());
    }

    @PostMapping(value = "/api/v1/kifaa/arrivals", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @RequiresFeature(FeatureCode.LOCATION_PROOF)
    public KifaaArrivalService.Sent arrival(@AuthenticationPrincipal AppPrincipal me, @RequestParam String requestToken,
                                            @RequestParam double lat, @RequestParam double lon,
                                            @RequestParam(required = false) Double accuracyM,
                                            @RequestParam(required = false) Boolean mocked,
                                            @RequestParam(defaultValue = "fr") String lang,
                                            @RequestPart("photo") MultipartFile photo) {
        rateLimiter.check("proof", me.id().toString(), 20, Duration.ofHours(1));
        return service.submit(me.id(), requestToken, lat, lon, accuracyM, mocked, photo, lang);
    }
}
