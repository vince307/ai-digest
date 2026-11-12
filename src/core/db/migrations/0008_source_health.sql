-- Per-source memory of the last check: what `fetch` saw for each channel handle and blog feed.
CREATE TABLE source_health (
  source          TEXT PRIMARY KEY,           -- handle (@…) or feed URL, as in sources.yaml
  kind            TEXT NOT NULL CHECK (kind IN ('youtube', 'blog')),
  last_checked_at TEXT NOT NULL,
  last_ok_at      TEXT,
  problem         TEXT CHECK (problem IN ('failed', 'empty')),
  problem_since   TEXT,
  last_reason     TEXT,
  CHECK ((problem IS NULL) = (problem_since IS NULL))
);
