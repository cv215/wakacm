package com.wakacm.auth;

import com.wakacm.common.Tokens;
import com.wakacm.configuration.WakacmProperties;
import com.wakacm.exception.BusinessException;
import com.wakacm.role.Permission;
import com.wakacm.security.AppPrincipal;
import com.wakacm.user.User;
import com.wakacm.user.UserDtos;
import com.wakacm.user.UserRepository;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.Optional;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
@RequiredArgsConstructor
public class SessionService {
    public record Opened(Long sessionId, Long userId, String refreshToken) {}

    /** Tolérance pour deux onglets qui rafraîchissent en même temps avec le même jeton. */
    private static final Duration ROTATION_GRACE = Duration.ofSeconds(20);

    /**
     * Chaque requête vérifie la session et le compte. Le résultat est gardé quelques secondes pour ne pas interroger
     * la base à chaque appel : une déconnexion ou une révocation l'efface aussitôt, un changement de rôle sous 5 s.
     */
    private static final long PRINCIPAL_TTL_MS = 5_000;

    private record Cached(Optional<AppPrincipal> principal, Long userId, long expiresAt) {}

    private final Map<Long, Cached> principals = new ConcurrentHashMap<>();
    private final UserSessionRepository sessions;
    private final UserRepository users;
    private final WakacmProperties properties;

    @Transactional
    public Opened open(Long userId, String userAgent) {
        String token = Tokens.generate();
        Instant now = Instant.now();
        UserSession session = new UserSession();
        session.setUserId(userId);
        session.setRefreshTokenHash(Tokens.hash(token));
        session.setUserAgent(userAgent == null ? null : userAgent.substring(0, Math.min(255, userAgent.length())));
        session.setLastUsedAt(now);
        session.setExpiresAt(now.plus(Duration.ofDays(properties.jwt().refreshDays())));
        sessions.save(session);
        return new Opened(session.getId(), userId, token);
    }

    /** Rotation du jeton. noRollbackFor : la révocation en cas de vol doit être conservée malgré l'erreur. */
    @Transactional(noRollbackFor = BusinessException.class)
    public Opened rotate(String refreshToken) {
        String hash = Tokens.hash(refreshToken);
        Instant now = Instant.now();
        UserSession session = sessions.findByTokenForUpdate(hash)
                .filter(s -> s.getRevokedAt() == null && s.getExpiresAt().isAfter(now))
                .orElseThrow(() -> BusinessException.unauthorized("SESSION_EXPIRED"));
        boolean reused = !hash.equals(session.getRefreshTokenHash());
        if (reused) {
            if (session.getRotatedAt().plus(ROTATION_GRACE).isBefore(now)) {
                session.setRevokedAt(now);
                throw BusinessException.unauthorized("SESSION_EXPIRED");
            }
            // Requête concurrente légitime : nouveau jeton d'accès, cookie déjà remplacé par l'autre réponse.
            return new Opened(session.getId(), session.getUserId(), null);
        }
        String token = Tokens.generate();
        session.setPreviousTokenHash(hash);
        session.setRefreshTokenHash(Tokens.hash(token));
        session.setRotatedAt(now);
        session.setLastUsedAt(now);
        return new Opened(session.getId(), session.getUserId(), token);
    }

    @Transactional
    public void closeByToken(String refreshToken) {
        sessions.findByTokenForUpdate(Tokens.hash(refreshToken)).ifPresent(s -> {
            s.setRevokedAt(Instant.now());
            forgetSession(s.getId());
        });
    }

    public Optional<AppPrincipal> loadPrincipal(Long userId, Long sessionId) {
        long now = System.currentTimeMillis();
        Cached cached = principals.get(sessionId);
        if (cached != null && cached.expiresAt() > now && cached.userId().equals(userId)) {
            return cached.principal();
        }
        Optional<AppPrincipal> principal = readPrincipal(userId, sessionId);
        principals.put(sessionId, new Cached(principal, userId, now + PRINCIPAL_TTL_MS));
        return principal;
    }

    /** Un changement de rôle ou de droits s'applique tout de suite aux sessions du compte. */
    public void forgetUser(Long userId) {
        afterCommit(() -> principals.values().removeIf(c -> c.userId().equals(userId)));
    }

    /** Droits d'un rôle modifiés : tous les comptes sont relus. */
    public void forgetAll() {
        afterCommit(principals::clear);
    }

    private void forgetSession(Long sessionId) {
        afterCommit(() -> principals.remove(sessionId));
    }

    /** Effacé tout de suite, puis de nouveau après l'enregistrement : une lecture faite entre-temps ne reste pas. */
    private static void afterCommit(Runnable forget) {
        forget.run();
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    forget.run();
                }
            });
        }
    }

    @Scheduled(fixedDelay = 60_000)
    void purgePrincipals() {
        long now = System.currentTimeMillis();
        principals.values().removeIf(c -> c.expiresAt() <= now);
    }

    private Optional<AppPrincipal> readPrincipal(Long userId, Long sessionId) {
        boolean active = sessions.findById(sessionId)
                .filter(s -> s.getUserId().equals(userId) && s.getRevokedAt() == null
                        && s.getExpiresAt().isAfter(Instant.now()))
                .isPresent();
        if (!active) {
            return Optional.empty();
        }
        return users.findWithPermissions(userId).filter(User::isEnabled).map(u -> new AppPrincipal(u.getId(),
                u.getEmail(), u.getRole().getName(),
                u.getRole().getPermissions().stream().map(Permission::getCode).collect(Collectors.toUnmodifiableSet()),
                sessionId, u.isMustChangePassword()));
    }

    @Transactional(readOnly = true)
    public List<UserDtos.SessionDto> list(Long userId, Long currentId) {
        return sessions.findActive(userId, Instant.now()).stream()
                .map(s -> new UserDtos.SessionDto(s.getId(), s.getUserAgent(), s.getCreatedAt(), s.getLastUsedAt(),
                        s.getId().equals(currentId)))
                .toList();
    }

    @Transactional
    public void revoke(Long userId, Long sessionId) {
        UserSession session = sessions.findById(sessionId).filter(s -> s.getUserId().equals(userId))
                .orElseThrow(() -> BusinessException.notFound("SESSION_NOT_FOUND"));
        session.setRevokedAt(Instant.now());
        forgetSession(sessionId);
    }

    @Transactional
    public void revokeOthers(Long userId, Long keepId) {
        sessions.revokeAll(userId, keepId, Instant.now());
        forgetUser(userId);
    }

    @Transactional
    @Scheduled(cron = "0 15 3 * * *")
    public void purge() {
        sessions.purge(Instant.now().minus(Duration.ofDays(30)));
    }
}
