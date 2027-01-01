package com.circleup.chat;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "conversations")
public class Conversation {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public String type;
    public String name = "";
    public String description = "";
    public String inviteCode;
    public String directKey;
    public Instant createdAt = Instant.now();
}
