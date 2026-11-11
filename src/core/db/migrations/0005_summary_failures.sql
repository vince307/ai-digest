CREATE TABLE summary_failures (
  item_id TEXT PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE,
  attempts INTEGER NOT NULL CHECK (attempts >= 1),
  last_attempt_at TEXT NOT NULL,
  reason TEXT NOT NULL
);
