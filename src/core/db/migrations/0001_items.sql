CREATE TABLE items (
  id TEXT PRIMARY KEY,
  source_id TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  published_at TEXT NOT NULL,
  seen_at TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('video', 'post')),
  duration_sec INTEGER,
  filter_status TEXT NOT NULL CHECK (filter_status IN ('pending', 'accepted', 'too_short', 'too_old'))
);

CREATE INDEX items_source_status ON items (source_id, filter_status);
