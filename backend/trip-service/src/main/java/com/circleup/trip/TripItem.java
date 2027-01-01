package com.circleup.trip;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "trip_items")
public class TripItem {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public long tripId;
    public LocalDate itemDate;
    public String startTime;
    public String title;
    public String place;
    public BigDecimal cost;
    public String addedBy;
}
