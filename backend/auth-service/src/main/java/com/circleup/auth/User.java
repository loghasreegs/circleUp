package com.circleup.auth;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "users")
class User {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;
    String name;
    String username;
    String email;
    String passwordHash;
    String bio = "";
    Instant createdAt = Instant.now();
}
