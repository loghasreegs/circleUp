package com.circleup.chat;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "calls")
public class Call {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public long conversationId;
    public long callerId;
    public String callerName;
    public long calleeId;
    public String calleeName;
    public boolean video;
    public String status = "RINGING";
    public Instant startedAt = Instant.now();
    public Instant answeredAt;
    public Instant endedAt;

    boolean involves(long userId) {
        return callerId == userId || calleeId == userId;
    }

    long other(long userId) {
        return callerId == userId ? calleeId : callerId;
    }
}
