package com.circleup.chat;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "messages")
public class Message {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public long conversationId;
    public long senderId;
    public String senderName;
    public String body;
    public Instant createdAt = Instant.now();
}
