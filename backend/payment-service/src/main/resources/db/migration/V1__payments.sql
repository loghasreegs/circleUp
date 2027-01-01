CREATE TABLE payments (
    id                  BIGINT AUTO_INCREMENT PRIMARY KEY,
    payer_id            BIGINT         NOT NULL,
    payer_name          VARCHAR(80)    NOT NULL,
    payee_id            BIGINT         NOT NULL,
    payee_name          VARCHAR(80)    NOT NULL,
    amount              DECIMAL(12, 2) NOT NULL,
    currency            CHAR(3)        NOT NULL,
    note                VARCHAR(200)   NOT NULL,
    status              VARCHAR(10)    NOT NULL, -- PENDING, PAID, CANCELLED
    order_id            VARCHAR(64)    UNIQUE,   -- Razorpay order
    provider_payment_id VARCHAR(64),             -- Razorpay payment
    created_at          DATETIME(6)    NOT NULL,
    paid_at             DATETIME(6)
);
CREATE INDEX idx_payments_payer ON payments (payer_id, id);
CREATE INDEX idx_payments_payee ON payments (payee_id, id);
