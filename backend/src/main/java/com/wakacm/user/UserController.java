package com.wakacm.user;

import com.wakacm.auth.SessionService;
import com.wakacm.security.AppPrincipal;
import com.wakacm.security.RateLimiter;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/users/me")
@RequiredArgsConstructor
public class UserController {
    private final UserService service;
    private final SessionService sessions;
    private final RateLimiter rateLimiter;

    @GetMapping
    public UserDtos.Profile me(@AuthenticationPrincipal AppPrincipal me) {
        return service.profile(me.id());
    }

    @PutMapping
    public UserDtos.Profile update(@AuthenticationPrincipal AppPrincipal me,
                                   @Valid @RequestBody UserDtos.UpdateProfile request) {
        return service.update(me.id(), request);
    }

    @PutMapping("/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@AuthenticationPrincipal AppPrincipal me,
                               @Valid @RequestBody UserDtos.ChangePassword request) {
        rateLimiter.check("password-check", me.id().toString(), 10, Duration.ofMinutes(15));
        service.changePassword(me.id(), me.sessionId(), request);
    }

    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal AppPrincipal me, @Valid @RequestBody UserDtos.DeleteAccount request) {
        rateLimiter.check("password-check", me.id().toString(), 10, Duration.ofMinutes(15));
        service.delete(me.id(), request.password());
    }

    @GetMapping("/sessions")
    public List<UserDtos.SessionDto> sessions(@AuthenticationPrincipal AppPrincipal me) {
        return sessions.list(me.id(), me.sessionId());
    }

    @DeleteMapping("/sessions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void revoke(@AuthenticationPrincipal AppPrincipal me, @PathVariable Long id) {
        sessions.revoke(me.id(), id);
    }
}
