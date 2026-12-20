package com.wakacm.location;

import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/places")
@RequiredArgsConstructor
public class PlaceController {
    private final PlaceService service;
    private final RateLimiter rateLimiter;

    @GetMapping("/search")
    public PlaceService.SearchResult search(@AuthenticationPrincipal AppPrincipal me,
                                            @RequestParam @Size(max = 120) String q,
                                            @RequestParam(required = false) Double lat,
                                            @RequestParam(required = false) Double lon,
                                            @RequestParam(defaultValue = "fr") @Pattern(regexp = "fr|en") String lang) {
        rateLimiter.check("search", me.id().toString(), 120, Duration.ofMinutes(1));
        return service.search(q, lat, lon, lang, me.id());
    }

    @GetMapping("/nearby")
    @RequiresFeature(FeatureCode.NEARBY)
    public List<Place> nearby(@AuthenticationPrincipal AppPrincipal me, @RequestParam String category,
                              @RequestParam double lat, @RequestParam double lon,
                              @RequestParam(defaultValue = "fr") @Pattern(regexp = "fr|en") String lang) {
        rateLimiter.check("nearby", me.id().toString(), 60, Duration.ofMinutes(1));
        return service.nearby(category, lat, lon, lang);
    }

    /** Grands lieux publics à afficher sur la portion de carte visible. */
    @GetMapping("/map")
    public List<Place> onMap(@AuthenticationPrincipal AppPrincipal me, @RequestParam double south,
                             @RequestParam double west, @RequestParam double north, @RequestParam double east) {
        rateLimiter.check("map-places", me.id().toString(), 120, Duration.ofMinutes(1));
        return service.onMap(south, west, north, east);
    }

    /** Ville et quartier d'un point, pour préremplir l'ajout d'un lieu. */
    @GetMapping("/area")
    public PlaceService.Area area(@AuthenticationPrincipal AppPrincipal me, @RequestParam double lat,
                                  @RequestParam double lon) {
        rateLimiter.check("area", me.id().toString(), 60, Duration.ofMinutes(1));
        return service.area(lat, lon);
    }

    /** Photo du lieu d'arrivée, montrée quand on y parvient ; pas de contenu si aucune n'est enregistrée. */
    @GetMapping("/photo")
    public ResponseEntity<PlaceService.PlacePhoto> photo(@AuthenticationPrincipal AppPrincipal me,
                                                         @RequestParam @Size(max = 200) String label,
                                                         @RequestParam double lat, @RequestParam double lon) {
        rateLimiter.check("place-photo", me.id().toString(), 60, Duration.ofMinutes(1));
        PlaceService.PlacePhoto photo = service.photo(label, lat, lon);
        return photo == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(photo);
    }

    @GetMapping("/reverse")
    public ResponseEntity<Place> reverse(@AuthenticationPrincipal AppPrincipal me, @RequestParam double lat,
                                         @RequestParam double lon,
                                         @RequestParam(defaultValue = "fr") @Pattern(regexp = "fr|en") String lang) {
        rateLimiter.check("reverse", me.id().toString(), 30, Duration.ofMinutes(1));
        Place place = service.reverse(lat, lon, lang);
        return place == null ? ResponseEntity.noContent().build() : ResponseEntity.ok(place);
    }
}
