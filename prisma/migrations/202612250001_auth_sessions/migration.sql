CREATE TABLE auth_sessions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE ON UPDATE RESTRICT,
    access_hash varchar(64) NOT NULL UNIQUE,
    refresh_hash varchar(64) NOT NULL UNIQUE,
    access_expires_at timestamptz NOT NULL,
    refresh_expires_at timestamptz NOT NULL,
    CHECK (access_expires_at < refresh_expires_at)
);
CREATE INDEX auth_sessions_user_id_idx ON auth_sessions(user_id);
