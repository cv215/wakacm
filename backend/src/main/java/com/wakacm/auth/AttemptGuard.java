package com.wakacm.auth;

import com.wakacm.common.Tokens;
import com.wakacm.exception.Attempt;
import com.wakacm.exception.AttemptException;
import java.time.Duration;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Freine les essais ratés : trois essais, 10 minutes d'attente, trois essais, 10 minutes d'attente, une dernière
 * tentative, puis 24 heures d'attente. Une réussite, ou 24 heures sans échec, remet le compte à zéro.
 */
@Service
@RequiredArgsConstructor
public class
AttemptGuard {
    static final Duration PAUSE = Duration.ofMinutes(10);
    static final Duration LONG_PAUSE = Duration.ofHours(24);
    private static final int FIRST = 3;
    private static final int SECOND = 6;
    private static final int LAST = 7;

    private final JdbcTemplate jdbc;

    /**
     * Compte l'essai comme raté avant même de le vérifier, puis {@link #succeeded} l'efface : des demandes envoyées
     * toutes en même temps ne peuvent donc pas dépasser la limite.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Attempt begin(String kind, String subject) {
        String id = id(kind, subject);
        long now = System.currentTimeMillis();
        jdbc.update("INSERT INTO access_attempts (id) VALUES (?) ON DUPLICATE KEY UPDATE failures = failures", id);
        long[] row = jdbc.queryForObject(
                "SELECT failures, last_at, locked_until FROM access_attempts WHERE id = ? FOR UPDATE",
                (rs, n) -> new long[] {rs.getLong(1), rs.getLong(2), rs.getLong(3)}, id);
        int failures = row[0] >= LAST || now - row[1] >= LONG_PAUSE.toMillis() ? 0 : (int) row[0];
        if (row[2] > now) {
            throw new AttemptException("TOO_MANY_ATTEMPTS", after((int) row[0], row[2] - now));
        }
        failures++;
        long pause = failures == FIRST || failures == SECOND ? PAUSE.toMillis()
                : failures == LAST ? LONG_PAUSE.toMillis() : 0;
        jdbc.update("UPDATE access_attempts SET failures = ?, last_at = ?, locked_until = ? WHERE id = ?", failures, now,
                pause == 0 ? 0 : now + pause, id);
        return after(failures, pause);
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void succeeded(String kind, String subject) {
        jdbc.update("DELETE FROM access_attempts WHERE id = ?", id(kind, subject));
    }

    @Scheduled(fixedDelay = 3_600_000)
    void purge() {
        jdbc.update("DELETE FROM access_attempts WHERE last_at < ?", System.currentTimeMillis() - LONG_PAUSE.toMillis());
    }

    private static Attempt after(int failures, long waitMs) {
        int done = failures >= LAST ? 0 : failures;
        int next = done < FIRST ? FIRST : done < SECOND ? SECOND : LAST;
        return new Attempt((waitMs + 999) / 1000, next - done, (next == LAST ? LONG_PAUSE : PAUSE).toSeconds());
    }

    /** Seule une empreinte est gardée : la table ne contient aucune adresse. */
    private static String id(String kind, String subject) {
        return Tokens.hash(kind + ':' + subject);
    }
}
