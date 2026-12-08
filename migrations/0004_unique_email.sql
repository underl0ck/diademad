-- Add UNIQUE constraint on users.email to prevent duplicate emails across providers.
-- SQLite does not support ALTER TABLE ADD CONSTRAINT, so we rebuild the table.

CREATE TABLE users_new (
  id            TEXT PRIMARY KEY,
  provider      TEXT NOT NULL,
  provider_id   TEXT NOT NULL,
  github_login  TEXT,
  email         TEXT UNIQUE,
  name          TEXT,
  avatar_url    TEXT,
  created_at    INTEGER NOT NULL,
  last_login_at INTEGER NOT NULL,
  UNIQUE(provider, provider_id)
);

INSERT INTO users_new (id, provider, provider_id, github_login, email, name, avatar_url, created_at, last_login_at)
  SELECT id, provider, provider_id, github_login, email, name, avatar_url, created_at, last_login_at
  FROM users;

DROP TABLE users;

ALTER TABLE users_new RENAME TO users;

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
