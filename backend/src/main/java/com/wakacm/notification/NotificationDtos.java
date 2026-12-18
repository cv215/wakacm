package com.wakacm.notification;

import com.wakacm.common.PageResponse;
import java.time.Instant;

public final class NotificationDtos {
    private NotificationDtos() {}

    public record NotificationDto(Long id, NotificationType type, String subject, String comment, boolean read,
                                  Instant createdAt) {}

    public record NotificationList(long unread, PageResponse<NotificationDto> page) {}

    public record Preferences(boolean reports, boolean contributions, boolean trips) {}
}
