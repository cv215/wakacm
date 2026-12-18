package com.wakacm.trip;

import com.wakacm.common.PageResponse;
import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/trips")
@RequiredArgsConstructor
public class TripController {
    private final TripService service;

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TripDtos.TripDto start(@AuthenticationPrincipal AppPrincipal me,
                                  @Valid @RequestBody TripDtos.StartTrip request) {
        return service.start(me.id(), request.routeId());
    }

    @PostMapping("/{id}/reroute")
    public TripDtos.TripDto reroute(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                    @Valid @RequestBody TripDtos.Reroute request) {
        return service.reroute(me.id(), id, request);
    }

    @PutMapping("/{id}/position")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void position(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                         @Valid @RequestBody TripDtos.Position request) {
        service.updatePosition(me.id(), id, request);
    }

    @PostMapping("/{id}/finish")
    public TripDtos.TripDto finish(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id,
                                   @Valid @RequestBody TripDtos.FinishTrip request) {
        return service.finish(me.id(), id, request);
    }

    @GetMapping("/history")
    @RequiresFeature(FeatureCode.HISTORY)
    public PageResponse<TripDtos.TripDto> history(@AuthenticationPrincipal AppPrincipal me,
                                                  @RequestParam(defaultValue = "0") int page,
                                                  @RequestParam(defaultValue = "20") int size) {
        return service.history(me.id(), page, size);
    }

    @DeleteMapping("/history")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void clear(@AuthenticationPrincipal AppPrincipal me) {
        service.deleteHistory(me.id());
    }

    @GetMapping("/{id}")
    public TripDtos.TripDetail get(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        return service.get(me.id(), id);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.delete(me.id(), id);
    }
}
