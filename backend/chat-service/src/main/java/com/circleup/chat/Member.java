package com.circleup.chat;

import jakarta.persistence.*;

@Entity
@Table(name = "members")
public class Member {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public long conversationId;
    public long userId;
    public String role = "MEMBER";
    public long lastReadId;
}
