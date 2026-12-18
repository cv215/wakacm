package com.wakacm.notification;

import java.time.Instant;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public interface NotificationRepository extends JpaRepository<Notification, Long> {
    Page<Notification> findByUserIdOrderByIdDesc(Long userId, Pageable pageable);

    long countByUserIdAndReadAtIsNull(Long userId);

    @Modifying
    @Query("""
            update Notification n set n.readAt = :now where n.userId = :userId and n.readAt is null
              and (:id is null or n.id = :id)""")
    void markRead(Long userId, Long id, Instant now);

    @Modifying
    @Query("delete from Notification n where n.createdAt < :limit")
    void deleteBefore(Instant limit);
}
