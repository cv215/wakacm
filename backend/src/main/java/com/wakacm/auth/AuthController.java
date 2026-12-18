package com.wakacm.auth;

import com.wakacm.common.Tokens;
import com.wakacm.configuration.WakacmProperties;
import com.wakacm.exception.Attempt;
import com.wakacm.exception.AttemptException;
import com.wakacm.exception.BusinessException;
import com.wakacm.security.JwtService;
import com.wakacm.security.RateLimiter;
import com.wakacm.user.UserService;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.time.Duration;
import java.util.Arrays;
import java.util.Optional;
import java.util.function.Supplier;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/auth")
@RequiredArgsConstructor
public class AuthController {
    /** Un cookie par compte : se connecter dans une fenêtre ne remplace pas le compte ouvert dans une autre. */
    private static final String COOKIE_PREFIX = "wakacm_refresh_";
    /**
     * Reconnaît l'appareil pour compter ses inscriptions ratées. L'adresse IP ne convient pas : les abonnés d'un même
     * opérateur mobile la partagent, et un seul maladroit les bloquerait tous.
     */
    private static final String DEVICE_COOKIE = "wakacm_device";

    private final AuthService service;
    private final SessionService sessions;
    private final JwtService jwt;
    private final UserService users;
    /**
     * Par adresse IP, limites très larges : chez les opérateurs mobiles, des centaines d'abonnés sortent par la même.
     * Elles n'arrêtent que les robots ; {@link AttemptGuard} protège chaque compte et chaque appareil.
     */
    private final RateLimiter rateLimiter;
    private final AttemptGuard attempts;
    private final WakacmProperties properties;

    @PostMapping("/register")
    public ResponseEntity<AuthDtos.TokenResponse> register(@Valid @RequestBody AuthDtos.Register request,
                                                           HttpServletRequest http,
                                                           HttpServletResponse response) {
        rateLimiter.check("register", http.getRemoteAddr(), 300, Duration.ofHours(1));
        Long userId = guarded("register", device(http, response), () -> service.register(request));
        return respond(HttpStatus.CREATED, sessions.open(userId, http.getHeader(HttpHeaders.USER_AGENT)));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthDtos.TokenResponse> login(@Valid @RequestBody AuthDtos.Login request,
                                                        HttpServletRequest http) {
        rateLimiter.check("login", http.getRemoteAddr(), 1000, Duration.ofMinutes(15));
        Long userId = guarded(AuthService.LOGIN, AuthService.normalize(request.email()),
                () -> service.authenticate(request));
        return respond(HttpStatus.OK, sessions.open(userId, http.getHeader(HttpHeaders.USER_AGENT)));
    }

    @PostMapping("/refresh")
    public ResponseEntity<AuthDtos.TokenResponse> refresh(@RequestBody AuthDtos.Account account,
                                                          HttpServletRequest http) {
        String token = refreshToken(http, account.accountId())
                .orElseThrow(() -> BusinessException.unauthorized("SESSION_EXPIRED"));
        return respond(HttpStatus.OK, sessions.rotate(token));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestBody AuthDtos.Account account, HttpServletRequest http) {
        Optional<String> token = refreshToken(http, account.accountId());
        if (token.isEmpty()) {
            return ResponseEntity.noContent().build();
        }
        sessions.closeByToken(token.get());
        return ResponseEntity.noContent()
                .header(HttpHeaders.SET_COOKIE, cookie(COOKIE_PREFIX + account.accountId(), "", Duration.ZERO).toString()).build();
    }

    @PostMapping("/forgot-password")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void forgotPassword(@Valid @RequestBody AuthDtos.ForgotPassword request, HttpServletRequest http) {
        rateLimiter.check("forgot", http.getRemoteAddr(), 200, Duration.ofHours(1));
        rateLimiter.check("forgot-email", AuthService.normalize(request.email()), 3, Duration.ofHours(1));
        service.forgotPassword(request.email());
    }

    @PostMapping("/verify-reset-code")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void verifyResetCode(@Valid @RequestBody AuthDtos.ResetCode request, HttpServletRequest http) {
        rateLimiter.check("reset", http.getRemoteAddr(), 300, Duration.ofHours(1));
        service.verifyResetCode(request);
    }

    @PostMapping("/reset-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void resetPassword(@Valid @RequestBody AuthDtos.ResetPassword request, HttpServletRequest http) {
        rateLimiter.check("reset", http.getRemoteAddr(), 300, Duration.ofHours(1));
        service.resetPassword(request);
    }

    private Long guarded(String kind, String subject, Supplier<Long> action) {
        Attempt attempt = attempts.begin(kind, subject);
        Long userId;
        try {
            userId = action.get();
        } catch (BusinessException e) {
            if (e.getStatus() == HttpStatus.FORBIDDEN) { // Compte désactivé : le mot de passe était juste.
                attempts.succeeded(kind, subject);
                throw e;
            }
            throw AttemptException.of(e, attempt);
        }
        attempts.succeeded(kind, subject);
        return userId;
    }

    private String device(HttpServletRequest http, HttpServletResponse response) {
        return cookie(http, DEVICE_COOKIE).orElseGet(() -> {
            String id = Tokens.generate();
            response.addHeader(HttpHeaders.SET_COOKIE, cookie(DEVICE_COOKIE, id, Duration.ofDays(365)).toString());
            return id;
        });
    }

    private ResponseEntity<AuthDtos.TokenResponse> respond(HttpStatus status, SessionService.Opened session) {
        ResponseEntity.BodyBuilder builder = ResponseEntity.status(status);
        if (session.refreshToken() != null) {
            builder.header(HttpHeaders.SET_COOKIE,
                    cookie(COOKIE_PREFIX + session.userId(), session.refreshToken(), Duration.ofDays(properties.jwt().refreshDays())).toString());
        }
        return builder.header(HttpHeaders.CACHE_CONTROL, "no-store").body(new AuthDtos.TokenResponse(
                jwt.issue(session.userId(), session.sessionId()), jwt.lifetimeSeconds(),
                users.profile(session.userId())));
    }

    private static Optional<String> refreshToken(HttpServletRequest http, Long accountId) {
        return cookie(http, COOKIE_PREFIX + accountId);
    }

    private static Optional<String> cookie(HttpServletRequest http, String name) {
        Cookie[] cookies = http.getCookies() == null ? new Cookie[0] : http.getCookies();
        return Arrays.stream(cookies).filter(c -> c.getName().equals(name))
                .map(Cookie::getValue).findFirst();
    }

    private ResponseCookie cookie(String name, String value, Duration maxAge) {
        return ResponseCookie.from(name, value).httpOnly(true).secure(properties.cookieSecure())
                .sameSite("Strict").path("/api/v1/auth").maxAge(maxAge).build();
    }
}
