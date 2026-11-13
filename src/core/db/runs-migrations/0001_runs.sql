-- Scheduled-run history (separate runs.db, own migration track; written only by `record-run`).
-- Times are ISO UTC text. Every text column holds a token from the wrapper's fixed vocabulary, never engine output.
CREATE TABLE runs (
  id INTEGER PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('daily', 'friday', 'check', 'backup')),
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL,
  exit INTEGER NOT NULL,
  alert INTEGER,
  reasons TEXT NOT NULL DEFAULT '',
  app_tag TEXT
);
CREATE INDEX runs_mode_started ON runs (mode, started_at);
CREATE TABLE run_steps (
  run_id INTEGER NOT NULL REFERENCES runs (id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  name TEXT NOT NULL,
  exit INTEGER NOT NULL,
  seconds INTEGER NOT NULL,
  skipped INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (run_id, seq)
);
