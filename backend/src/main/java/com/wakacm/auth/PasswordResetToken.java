package com.wakacm.auth;

import com.wakacm.common.BaseEntity;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "password_reset_tokens")
@Getter
@Setter
public class PasswordResetToken extends BaseEntity {
    private Long userId;
    private String tokenHash;
    private Instant expiresAt;
    private Instant usedAt;
    /** Essais ratés pour ce code ; au-delà de la limite, il ne vaut plus rien. */
    private int failures;
}
