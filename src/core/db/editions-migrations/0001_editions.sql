-- Digest editions (separate editions.db, own migration track; created only by the first edition write).
-- ISO UTC text, edition labels (YYYY-Www-d, d = ISO weekday of the slot), item ids and fixed words only.
-- `week` is the ISO week of ai-digest.db `digests`/`digest_items`; the previous image never opens this file.
-- IF NOT EXISTS: two first writers can both apply this file.
CREATE TABLE IF NOT EXISTS editions (
  label TEXT PRIMARY KEY CHECK (label GLOB '[0-9][0-9][0-9][0-9]-W[0-9][0-9]-[25]'),
  week TEXT NOT NULL CHECK (week = substr(label, 1, 8)),
  slot INTEGER NOT NULL CHECK (slot IN (2, 5) AND slot = CAST(substr(label, 10, 1) AS INTEGER)),
  path TEXT NOT NULL,
  created_at TEXT NOT NULL,
  built_at TEXT NOT NULL,
  send_started_at TEXT,
  sent_at TEXT
);
CREATE TABLE IF NOT EXISTS edition_items (
  item_id TEXT PRIMARY KEY,
  edition TEXT NOT NULL REFERENCES editions (label),
  added_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS edition_items_edition ON edition_items (edition);
