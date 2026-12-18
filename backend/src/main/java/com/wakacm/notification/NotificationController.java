package com.wakacm.notification;

import com.wakacm.featuremanagement.FeatureCode;
import com.wakacm.featuremanagement.RequiresFeature;
import com.wakacm.security.AppPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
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
@RequestMapping("/api/v1/notifications")
@RequiresFeature(FeatureCode.NOTIFICATIONS)
@RequiredArgsConstructor
public class NotificationController {
    private final NotificationService service;

    @GetMapping
    public NotificationDtos.NotificationList list(@AuthenticationPrincipal AppPrincipal me,
                                                  @RequestParam(defaultValue = "0") int page,
                                                  @RequestParam(defaultValue = "20") int size) {
        return service.list(me.id(), page, size);
    }

    @PostMapping("/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void read(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        service.markRead(me.id(), id);
    }

    @PostMapping("/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void readAll(@AuthenticationPrincipal AppPrincipal me) {
        service.markRead(me.id(), null);
    }

    @GetMapping("/preferences")
    public NotificationDtos.Preferences preferences(@AuthenticationPrincipal AppPrincipal me) {
        return service.getPreferences(me.id());
    }

    @PutMapping("/preferences")
    public NotificationDtos.Preferences update(@AuthenticationPrincipal AppPrincipal me,
                                               @RequestBody NotificationDtos.Preferences request) {
        return service.updatePreferences(me.id(), request);
    }
}
