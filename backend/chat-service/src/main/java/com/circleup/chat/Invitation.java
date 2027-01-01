package com.circleup.chat;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "invitations")
public class Invitation {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public long conversationId;
    public long inviterId;
    public String inviterName;
    public long inviteeId;
    public String status = "PENDING";
    public Instant createdAt = Instant.now();
}
