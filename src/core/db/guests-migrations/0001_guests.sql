-- Guest access (separate guests.db, own migration track; created only by the first writer).
-- Fixed words and ISO UTC text times only. IF NOT EXISTS: two first writers can both apply this file.
-- "Expired" is not a stored state: it is `invited` with now past `invite_expires_at`.
CREATE TABLE IF NOT EXISTS guests (
  id INTEGER PRIMARY KEY,
  address TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL CHECK (state IN ('invited', 'active', 'disabled')),
  invited_at TEXT,
  invite_expires_at TEXT,
  activated_at TEXT,
  last_login_at TEXT,
  disabled_at TEXT
);
CREATE TABLE IF NOT EXISTS guest_tokens (
  token_hash TEXT PRIMARY KEY,
  guest_id INTEGER NOT NULL REFERENCES guests (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('invite', 'login')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE TABLE IF NOT EXISTS guest_sessions (
  token_hash TEXT PRIMARY KEY,
  guest_id INTEGER NOT NULL REFERENCES guests (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS guest_link_requests (
  id INTEGER PRIMARY KEY,
  guest_id INTEGER NOT NULL REFERENCES guests (id) ON DELETE CASCADE,
  at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS guest_logins (
  id INTEGER PRIMARY KEY,
  guest_id INTEGER NOT NULL REFERENCES guests (id) ON DELETE CASCADE,
  at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS guest_tokens_guest ON guest_tokens (guest_id);
CREATE INDEX IF NOT EXISTS guest_sessions_guest ON guest_sessions (guest_id);
CREATE INDEX IF NOT EXISTS guest_link_requests_guest ON guest_link_requests (guest_id);
CREATE INDEX IF NOT EXISTS guest_link_requests_at ON guest_link_requests (at);
CREATE INDEX IF NOT EXISTS guest_logins_guest ON guest_logins (guest_id);
