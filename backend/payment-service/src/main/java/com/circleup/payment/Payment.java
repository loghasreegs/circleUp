package com.circleup.payment;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "payments")
public class Payment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    public Long id;
    public long payerId;
    public String payerName;
    public long payeeId;
    public String payeeName;
    public BigDecimal amount;
    public String currency;
    public String note;
    public String status = "PENDING";
    public String orderId;
    public String providerPaymentId;
    public Instant createdAt = Instant.now();
    public Instant paidAt;
}
