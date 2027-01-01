package com.circleup.trip;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "trips")
public class Trip {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public long ownerId;
    public String title;
    public String destination;
    public LocalDate startDate;
    public LocalDate endDate;
    public BigDecimal budget;
    public String notes;
}
