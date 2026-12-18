package com.wakacm.auth;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "user_sessions")
@Getter
@Setter
public class UserSession extends BaseEntity {
    private Long userId;
    private String refreshTokenHash;
    /** Empreinte du jeton précédent : sa réutilisation révèle un vol et ferme la session. */
    private String previousTokenHash;
    private Instant rotatedAt;
    private String userAgent;
    private Instant lastUsedAt;
    private Instant expiresAt;
    private Instant revokedAt;
}
