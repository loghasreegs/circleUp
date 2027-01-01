CREATE TABLE conversations (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    type        VARCHAR(10)  NOT NULL, -- DIRECT, GROUP, STUDY, BUSINESS
    name        VARCHAR(80)  NOT NULL,
    description VARCHAR(300) NOT NULL,
    invite_code VARCHAR(32)  UNIQUE,   -- null for direct chats
    direct_key  VARCHAR(50)  UNIQUE,   -- "smallerId:largerId", so two people have one direct chat
    created_at  DATETIME(6)  NOT NULL
);

CREATE TABLE members (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT      NOT NULL,
    user_id         BIGINT      NOT NULL,
    role            VARCHAR(10) NOT NULL, -- ADMIN, MEMBER
    last_read_id    BIGINT      NOT NULL DEFAULT 0,
    CONSTRAINT uq_member UNIQUE (conversation_id, user_id),
    CONSTRAINT fk_member_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id)
);
CREATE INDEX idx_members_user ON members (user_id);

CREATE TABLE messages (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT        NOT NULL,
    sender_id       BIGINT        NOT NULL,
    sender_name     VARCHAR(80)   NOT NULL,
    body            VARCHAR(4000) NOT NULL,
    created_at      DATETIME(6)   NOT NULL,
    CONSTRAINT fk_message_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id)
);
CREATE INDEX idx_messages_conversation ON messages (conversation_id, id);

CREATE TABLE invitations (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT      NOT NULL,
    inviter_id      BIGINT      NOT NULL,
    inviter_name    VARCHAR(80) NOT NULL,
    invitee_id      BIGINT      NOT NULL,
    status          VARCHAR(10) NOT NULL, -- PENDING, ACCEPTED, DECLINED
    created_at      DATETIME(6) NOT NULL,
    CONSTRAINT fk_invitation_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id)
);
CREATE INDEX idx_invitations_invitee ON invitations (invitee_id, status);

CREATE TABLE calls (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    conversation_id BIGINT      NOT NULL,
    caller_id       BIGINT      NOT NULL,
    caller_name     VARCHAR(80) NOT NULL,
    callee_id       BIGINT      NOT NULL,
    callee_name     VARCHAR(80) NOT NULL,
    video           BOOLEAN     NOT NULL,
    status          VARCHAR(10) NOT NULL, -- RINGING, ACTIVE, ENDED, MISSED, DECLINED
    started_at      DATETIME(6) NOT NULL,
    answered_at     DATETIME(6),
    ended_at        DATETIME(6),
    CONSTRAINT fk_call_conversation FOREIGN KEY (conversation_id) REFERENCES conversations (id)
);
CREATE INDEX idx_calls_caller ON calls (caller_id, id);
CREATE INDEX idx_calls_callee ON calls (callee_id, id);
