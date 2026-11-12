CREATE TABLE post_texts (
  item_id    TEXT PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE,
  origin     TEXT NOT NULL CHECK (origin IN ('feed', 'page')),
  complete   INTEGER NOT NULL CHECK (complete IN (0, 1)),
  text       TEXT NOT NULL,
  chars      INTEGER NOT NULL,
  fetched_at TEXT NOT NULL,
  detail     TEXT
);
