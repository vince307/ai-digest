CREATE TABLE summaries (
  item_id TEXT PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE,
  verdict TEXT NOT NULL CHECK (verdict IN ('watch', 'skim', 'skip')),
  json TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_sha256 TEXT NOT NULL,
  input_chars INTEGER NOT NULL,
  trimmed INTEGER NOT NULL CHECK (trimmed IN (0, 1)),
  usage TEXT,
  cost_usd REAL,
  created_at TEXT NOT NULL
);

CREATE INDEX summaries_verdict ON summaries (verdict);
