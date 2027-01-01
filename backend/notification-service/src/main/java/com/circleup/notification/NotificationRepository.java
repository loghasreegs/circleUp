package com.circleup.notification;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.transaction.annotation.Transactional;

interface NotificationRepository extends JpaRepository<Notification, Long> {
    List<Notification> findTop100ByUserIdOrderByIdDesc(long userId);
    long countByUserIdAndSeenFalse(long userId);

    @Transactional @Modifying
    @Query("update Notification n set n.seen = true where n.userId = :userId and n.id = :id")
    void markSeen(long userId, long id);

    @Transactional @Modifying
    @Query("update Notification n set n.seen = true where n.userId = :userId and n.seen = false")
    void markAllSeen(long userId);
}
