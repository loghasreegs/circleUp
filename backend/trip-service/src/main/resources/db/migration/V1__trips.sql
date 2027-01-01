CREATE TABLE trips (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    owner_id    BIGINT         NOT NULL,
    title       VARCHAR(100)   NOT NULL,
    destination VARCHAR(100)   NOT NULL,
    start_date  DATE           NOT NULL,
    end_date    DATE           NOT NULL,
    budget      DECIMAL(12, 2) NOT NULL,
    notes       VARCHAR(2000)  NOT NULL
);

CREATE TABLE trip_members (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    trip_id      BIGINT      NOT NULL,
    user_id      BIGINT      NOT NULL,
    user_name    VARCHAR(80) NOT NULL,
    inviter_name VARCHAR(80) NOT NULL,
    status       VARCHAR(10) NOT NULL, -- INVITED, JOINED
    CONSTRAINT uq_trip_member UNIQUE (trip_id, user_id),
    CONSTRAINT fk_trip_member FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE
);
CREATE INDEX idx_trip_members_user ON trip_members (user_id, status);

CREATE TABLE trip_items (
    id         BIGINT AUTO_INCREMENT PRIMARY KEY,
    trip_id    BIGINT         NOT NULL,
    item_date  DATE           NOT NULL,
    start_time VARCHAR(5)     NOT NULL, -- HH:mm, or empty for all day
    title      VARCHAR(120)   NOT NULL,
    place      VARCHAR(120)   NOT NULL,
    cost       DECIMAL(12, 2) NOT NULL,
    added_by   VARCHAR(80)    NOT NULL,
    CONSTRAINT fk_trip_item FOREIGN KEY (trip_id) REFERENCES trips (id) ON DELETE CASCADE
);
