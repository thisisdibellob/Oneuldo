-- Guardian (보호자) access to a player's (자녀) play reports.
-- The player issues a one-time code after agreeing to share; the guardian redeems it to create an ACTIVE link.
-- Codes are stored only as SHA-256 hashes. Revoking a link never deletes the player's play records.

CREATE TABLE guardian_link_codes (
    id          uuid PRIMARY KEY,
    child_id    uuid        NOT NULL REFERENCES member(id),
    code_hash   varchar(64) NOT NULL,
    created_at  timestamptz NOT NULL,
    expires_at  timestamptz NOT NULL,
    used_at     timestamptz,
    used_by     uuid REFERENCES member(id),
    CONSTRAINT uq_guardian_link_code_hash UNIQUE (code_hash)
);
CREATE INDEX idx_guardian_link_codes_child ON guardian_link_codes(child_id, created_at DESC);

CREATE TABLE guardian_child_links (
    id           uuid PRIMARY KEY,
    guardian_id  uuid        NOT NULL REFERENCES member(id),
    child_id     uuid        NOT NULL REFERENCES member(id),
    status       varchar(20) NOT NULL,
    approved_at  timestamptz NOT NULL,
    revoked_at   timestamptz,
    CONSTRAINT ck_guardian_link_status CHECK (status IN ('ACTIVE', 'REVOKED')),
    CONSTRAINT ck_guardian_link_not_self CHECK (guardian_id <> child_id)
);
-- At most one active link per guardian and player; revoked rows stay as history.
CREATE UNIQUE INDEX uq_guardian_link_active ON guardian_child_links(guardian_id, child_id) WHERE status = 'ACTIVE';
CREATE INDEX idx_guardian_links_guardian ON guardian_child_links(guardian_id, status);
CREATE INDEX idx_guardian_links_child ON guardian_child_links(child_id, status);

-- Redeem attempts, for the per-guardian failure limit.
CREATE TABLE guardian_link_attempts (
    id            uuid PRIMARY KEY,
    guardian_id   uuid        NOT NULL REFERENCES member(id),
    attempted_at  timestamptz NOT NULL,
    success       boolean     NOT NULL
);
CREATE INDEX idx_guardian_link_attempts ON guardian_link_attempts(guardian_id, attempted_at DESC);
