package com.circleup.notification;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "notifications")
public class Notification {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public long userId;
    public String type;
    public String title;
    public String body;
    public String link;
    public boolean seen;
    public Instant createdAt = Instant.now();
}
