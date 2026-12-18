package com.wakacm.user;

import com.wakacm.common.BaseEntity;
import com.wakacm.role.Role;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "users")
@Getter
@Setter
public class User extends BaseEntity {
    private String firstName;
    private String lastName;
    private String phone;
    private String email;
    private String passwordHash;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "role_id")
    private Role role;

    @Column(nullable = false)
    private boolean enabled = true;

    @Column(nullable = false)
    private boolean mustChangePassword;

    private Instant lastLoginAt;
    private String language = "fr";
    private String theme = "light";

    /** Durée de conservation de l'historique en jours ; null = illimitée. */
    private Integer historyRetentionDays;
}
