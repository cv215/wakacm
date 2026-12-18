package com.wakacm.configuration;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.UpdateTimestamp;

@Entity
@Table(name = "application_settings")
@Getter
@Setter
public class ApplicationSetting {
    @Id
    @Column(name = "setting_key")
    private String key;

    @Column(name = "setting_value", nullable = false)
    private String value;

    private String description;

    /** Les réglages internes (ex. état du bootstrap) ne sont pas modifiables depuis l'administration. */
    @Column(nullable = false)
    private boolean internal;

    @UpdateTimestamp
    private Instant updatedAt;
}
