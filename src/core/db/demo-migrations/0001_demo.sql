-- Demo access (separate demo.db, own migration track; created only by the first writer).
-- ISO UTC text times and fixed words only; tokens and sessions are stored as hashes. The address is the only personal
-- datum and lives only in `contacts` (with the consent time). IF NOT EXISTS: two first writers can both apply this file.
CREATE TABLE IF NOT EXISTS contacts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  address TEXT NOT NULL UNIQUE,
  consent_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  first_entry_at TEXT,
  last_entry_at TEXT,
  entries INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS tokens (
  token_hash TEXT PRIMARY KEY,
  contact_id INTEGER NOT NULL REFERENCES contacts (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  contact_id INTEGER NOT NULL REFERENCES contacts (id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
-- The limits survive a restart and a removal of the contact: the row stays, the contact link is cleared.
CREATE TABLE IF NOT EXISTS link_requests (
  at TEXT NOT NULL,
  contact_id INTEGER REFERENCES contacts (id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS samples (
  at TEXT NOT NULL,
  contact_id INTEGER REFERENCES contacts (id) ON DELETE SET NULL,
  edition TEXT,
  result TEXT NOT NULL CHECK (result IN ('sent', 'failed', 'uncertain'))
);
CREATE INDEX IF NOT EXISTS link_requests_at ON link_requests (at);
CREATE INDEX IF NOT EXISTS samples_at ON samples (at);
