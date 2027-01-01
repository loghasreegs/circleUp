package com.circleup.trip;

import jakarta.persistence.*;

@Entity
@Table(name = "trip_members")
public class TripMember {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public long tripId;
    public long userId;
    public String userName;
    public String inviterName;
    public String status;
}
