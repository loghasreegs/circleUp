CREATE TABLE notifications (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id    BIGINT       NOT NULL,
    type       VARCHAR(20)  NOT NULL,
    title      VARCHAR(160) NOT NULL,
    body       VARCHAR(300) NOT NULL,
    link       VARCHAR(200) NOT NULL,
    seen       BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at DATETIME(6)  NOT NULL
);
CREATE INDEX idx_notifications_user ON notifications (user_id, seen, id);
