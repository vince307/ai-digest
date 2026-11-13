-- Portal auth store (separate portal.db, own migration track). Times are ISO UTC text; only hashes are stored.
CREATE TABLE login_tokens (
  token_hash TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE login_requests (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL
);
CREATE INDEX login_requests_at ON login_requests (at);
