package com.wakacm.routing;

import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/routes")
@RequiredArgsConstructor
public class RouteController {
    private final RoutingService service;
    private final RateLimiter rateLimiter;

    @PostMapping("/calculate")
    public RouteDtos.CalculateResponse calculate(@AuthenticationPrincipal AppPrincipal me,
                                                 @Valid @RequestBody RouteDtos.CalculateRequest request) {
        rateLimiter.check("route", me.id().toString(), 30, Duration.ofMinutes(1));
        return service.calculate(me.id(), request);
    }

    /** Sert au changement de langue en cours de trajet : la voix et le texte suivent. */
    @GetMapping("/instructions")
    public List<RouteDtos.RouteTranslation> instructions(@AuthenticationPrincipal AppPrincipal me,
                                                         @RequestParam @Size(min = 1, max = 5) List<Long> ids,
                                                         @RequestParam @Pattern(regexp = "fr|en") String language) {
        rateLimiter.check("route", me.id().toString(), 30, Duration.ofMinutes(1));
        return service.translate(me.id(), ids, language);
    }

    @GetMapping("/{id}")
    public RouteDtos.RouteDto get(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        return service.get(me.id(), id);
    }
}
