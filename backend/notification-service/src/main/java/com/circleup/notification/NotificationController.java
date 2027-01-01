package com.circleup.notification;

import com.circleup.common.CurrentUser;
import com.circleup.common.InternalClient;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class NotificationController {
    record Create(long userId, @NotBlank String type, @NotBlank String title, @NotNull String body, @NotNull String link) {}

    private final NotificationRepository repo;
    private final InternalClient internal;

    NotificationController(NotificationRepository repo, InternalClient internal) {
        this.repo = repo;
        this.internal = internal;
    }

    @GetMapping("/api/notifications")
    List<Notification> list(@AuthenticationPrincipal CurrentUser me) {
        return repo.findTop100ByUserIdOrderByIdDesc(me.id());
    }

    @GetMapping("/api/notifications/unread-count")
    Map<String, Long> unread(@AuthenticationPrincipal CurrentUser me) {
        return Map.of("count", repo.countByUserIdAndSeenFalse(me.id()));
    }

    @PostMapping("/api/notifications/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void read(@AuthenticationPrincipal CurrentUser me, @PathVariable long id) {
        repo.markSeen(me.id(), id);
    }

    @PostMapping("/api/notifications/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void readAll(@AuthenticationPrincipal CurrentUser me) {
        repo.markAllSeen(me.id());
    }

    @PostMapping("/internal/notifications")
    @ResponseStatus(HttpStatus.CREATED)
    void create(@Valid @RequestBody Create r) {
        Notification n = new Notification();
        n.userId = r.userId();
        n.type = r.type();
        n.title = cut(r.title(), 160);
        n.body = cut(r.body(), 300);
        n.link = cut(r.link(), 200);
        repo.save(n);
        internal.push(n.userId, Map.of("type", "notification", "notification", n));
    }

    private static String cut(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max - 1) + "…";
    }
}
