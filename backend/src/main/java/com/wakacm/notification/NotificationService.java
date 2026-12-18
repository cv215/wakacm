package com.wakacm.notification;

import com.wakacm.common.PageResponse;
import java.time.Duration;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class NotificationService {
    private final NotificationRepository notifications;
    private final NotificationPreferenceRepository preferences;

    @Transactional
    public void notify(Long userId, NotificationType type, String subject, String comment) {
        if (!preferencesOf(userId).accepts(type)) {
            return;
        }
        Notification notification = new Notification();
        notification.setUserId(userId);
        notification.setType(type);
        notification.setSubject(subject);
        notification.setComment(comment);
        notifications.save(notification);
    }

    @Transactional(readOnly = true)
    public NotificationDtos.NotificationList list(Long userId, int page, int size) {
        return new NotificationDtos.NotificationList(notifications.countByUserIdAndReadAtIsNull(userId),
                PageResponse.of(notifications.findByUserIdOrderByIdDesc(userId, PageResponse.request(page, size)),
                        n -> new NotificationDtos.NotificationDto(n.getId(), n.getType(), n.getSubject(),
                                n.getComment(), n.getReadAt() != null, n.getCreatedAt())));
    }

    /** @param id notification à marquer, ou null pour toutes */
    @Transactional
    public void markRead(Long userId, Long id) {
        notifications.markRead(userId, id, Instant.now());
    }

    @Transactional(readOnly = true)
    public NotificationDtos.Preferences getPreferences(Long userId) {
        NotificationPreference p = preferencesOf(userId);
        return new NotificationDtos.Preferences(p.isReports(), p.isContributions(), p.isTrips());
    }

    @Transactional
    public NotificationDtos.Preferences updatePreferences(Long userId, NotificationDtos.Preferences request) {
        NotificationPreference p = preferencesOf(userId);
        p.setUserId(userId);
        p.setReports(request.reports());
        p.setContributions(request.contributions());
        p.setTrips(request.trips());
        preferences.save(p);
        return request;
    }

    private NotificationPreference preferencesOf(Long userId) {
        return preferences.findById(userId).orElseGet(NotificationPreference::new);
    }

    @Transactional
    @Scheduled(cron = "0 30 3 * * *")
    public void purge() {
        notifications.deleteBefore(Instant.now().minus(Duration.ofDays(180)));
    }
}
