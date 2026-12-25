CREATE TABLE purchase_replays (
    user_id uuid NOT NULL REFERENCES users(id) ON UPDATE RESTRICT ON DELETE CASCADE,
    target varchar(96) NOT NULL,
    request_key varchar(128) NOT NULL CHECK (length(request_key) > 0),
    payload text NOT NULL,
    result text NOT NULL,
    expires_at timestamptz NOT NULL,
    PRIMARY KEY (user_id, target, request_key)
);
CREATE INDEX purchase_replays_expiry ON purchase_replays(expires_at);
