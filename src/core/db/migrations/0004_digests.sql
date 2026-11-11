CREATE TABLE digests (
  week TEXT PRIMARY KEY CHECK (week GLOB '[0-9][0-9][0-9][0-9]-W[0-9][0-9]'),
  path TEXT NOT NULL,
  created_at TEXT NOT NULL,
  built_at TEXT NOT NULL,
  sent_at TEXT
);

CREATE TABLE digest_items (
  item_id TEXT PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE,
  week TEXT NOT NULL REFERENCES digests (week),
  section TEXT NOT NULL CHECK (section IN ('summary', 'no_transcript', 'post')),
  added_at TEXT NOT NULL
);

CREATE INDEX digest_items_week ON digest_items (week);
