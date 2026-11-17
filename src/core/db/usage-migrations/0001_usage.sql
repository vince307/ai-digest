-- Claude call log (separate usage.db, own migration track; created only by the first recorded call).
-- Numbers and fixed words only: no prompt, transcript, question or answer text (`prompt_sha256` is a digest).
-- Times are ISO UTC text; `at` is the call's end. IF NOT EXISTS: two first writers can both apply this file.
CREATE TABLE IF NOT EXISTS calls (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('summarise', 'summarise_post', 'chat', 'share', 'preview')),
  item_id TEXT,
  thread_id INTEGER,
  message_id INTEGER,
  share_id INTEGER,
  preview_id INTEGER,
  turn_id TEXT,
  attempt INTEGER,
  model TEXT,
  outcome TEXT NOT NULL,
  subtype TEXT,
  is_error INTEGER,
  measured TEXT NOT NULL CHECK (measured IN ('full', 'partial', 'none')),
  input_tokens INTEGER,
  output_tokens INTEGER,
  cache_read_tokens INTEGER,
  cache_creation_tokens INTEGER,
  cost_usd REAL,
  num_turns INTEGER,
  duration_ms INTEGER,
  prompt_sha256 TEXT
);
CREATE INDEX IF NOT EXISTS calls_at ON calls (at);
CREATE INDEX IF NOT EXISTS calls_thread ON calls (thread_id);
CREATE INDEX IF NOT EXISTS calls_source_at ON calls (source, at);
