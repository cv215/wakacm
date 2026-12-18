package com.wakacm.auth;

import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface UserSessionRepository extends JpaRepository<UserSession, Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from UserSession s where s.refreshTokenHash = :hash or s.previousTokenHash = :hash")
    Optional<UserSession> findByTokenForUpdate(String hash);

    @Query("""
            select s from UserSession s where s.userId = :userId and s.revokedAt is null
              and s.expiresAt > :now order by s.lastUsedAt desc""")
    List<UserSession> findActive(Long userId, Instant now);

    @Modifying
    @Query("""
            update UserSession s set s.revokedAt = :now where s.userId = :userId and s.revokedAt is null
              and (:keepId is null or s.id <> :keepId)""")
    void revokeAll(Long userId, Long keepId, Instant now);

    @Modifying
    @Query("delete from UserSession s where s.expiresAt < :limit or s.revokedAt < :limit")
    void purge(Instant limit);
}
