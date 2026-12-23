package com.wakacm.monitoring;

import com.wakacm.common.PageResponse;
import com.wakacm.exception.BusinessException;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class ErrorController {
    private final ErrorEventService service;
    private final RateLimiter rateLimiter;

    /**
     * Panne survenue sur le site ou dans l'application. Ouvert sans connexion : une panne peut se produire avant
     * (écran de connexion, démarrage). Limité par adresse pour qu'on ne puisse pas remplir le journal.
     */
    @PostMapping("/api/v1/errors")
    public ResponseEntity<Void> report(@AuthenticationPrincipal AppPrincipal me, HttpServletRequest request,
                                       @Valid @RequestBody ErrorDtos.ClientError error) {
        rateLimiter.check("client-errors", me != null ? "u" + me.id() : "ip" + request.getRemoteAddr(), 20,
                Duration.ofMinutes(1));
        service.recordClient(error, me == null ? null : me.id());
        return ResponseEntity.accepted().build();
    }

    @GetMapping("/api/v1/admin/errors")
    @PreAuthorize("hasAuthority('MONITORING_VIEW')")
    public PageResponse<ErrorDtos.ErrorDto> list(@RequestParam(defaultValue = "false") boolean resolved,
                                                 @RequestParam(defaultValue = "0") int page,
                                                 @RequestParam(defaultValue = "20") int size) {
        return service.list(resolved, page, size);
    }

    @GetMapping("/api/v1/admin/errors/summary")
    @PreAuthorize("hasAuthority('MONITORING_VIEW')")
    public ErrorDtos.Summary summary() {
        return service.summary();
    }

    @PutMapping("/api/v1/admin/errors/{id}/resolved")
    @PreAuthorize("hasAuthority('MONITORING_VIEW')")
    public ResponseEntity<Void> resolve(@PathVariable long id, @RequestParam(defaultValue = "true") boolean value) {
        if (!service.resolve(id, value)) {
            throw BusinessException.notFound("ERROR_NOT_FOUND");
        }
        return ResponseEntity.noContent().build();
    }
}
