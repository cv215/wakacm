package com.wakacm.notification;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "notification_preferences")
@Getter
@Setter
public class NotificationPreference {
    @Id
    private Long userId;
    private boolean reports = true;
    private boolean contributions = true;
    private boolean trips = true;

    boolean accepts(NotificationType type) {
        return switch (type.group) {
            case REPORTS -> reports;
            case CONTRIBUTIONS -> contributions;
            case TRIPS -> trips;
            case ALWAYS -> true;
        };
    }
}
