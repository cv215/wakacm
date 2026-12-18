package com.wakacm.voice;

import com.wakacm.configuration.WakacmProperties;
import com.wakacm.exception.BusinessException;
import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.util.UriComponentsBuilder;

/** Phrases du guidage en MP3 : tous les téléphones savent lire un son, pas tous prononcer un texte. */
@Slf4j
@RestController
@RequestMapping("/api/v1/voice")
@RequiredArgsConstructor
public class VoiceController {
    private static final MediaType MP3 = MediaType.parseMediaType("audio/mpeg");

    private final RestClient providerRestClient;
    private final WakacmProperties properties;
    private final RateLimiter rateLimiter;

    @GetMapping
    @RequiresFeature(FeatureCode.VOICE_GUIDANCE)
    public ResponseEntity<byte[]> speak(@AuthenticationPrincipal AppPrincipal me,
                                        @RequestParam @NotBlank @Size(max = 400) String text,
                                        @RequestParam @Pattern(regexp = "fr|en") String lang) {
        rateLimiter.check("voice", me.id().toString(), 120, Duration.ofMinutes(1));
        String url = properties.voice().url();
        if (url == null || url.isBlank()) {
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "VOICE_UNAVAILABLE");
        }
        URI uri = UriComponentsBuilder.fromUriString(url + "/speak").queryParam("lang", lang)
                .queryParam("text", "{text}").encode().buildAndExpand(text).toUri();
        try {
            byte[] sound = providerRestClient.get().uri(uri).retrieve().body(byte[].class);
            return ResponseEntity.ok().contentType(MP3)
                    .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePrivate()).body(sound);
        } catch (RestClientException e) {
            log.warn("Synthèse vocale indisponible : {}", e.getClass().getSimpleName());
            throw new BusinessException(HttpStatus.SERVICE_UNAVAILABLE, "VOICE_UNAVAILABLE");
        }
    }
}
