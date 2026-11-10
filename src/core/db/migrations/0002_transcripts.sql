ALTER TABLE items ADD COLUMN audio_language TEXT;

CREATE TABLE transcripts (
  item_id TEXT PRIMARY KEY REFERENCES items (id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('ok', 'no_captions', 'unavailable', 'age_restricted', 'blocked', 'error')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_attempt_at TEXT NOT NULL,
  mechanism TEXT CHECK (mechanism IN ('primary', 'fallback')),
  language TEXT,
  track_kind TEXT CHECK (track_kind IN ('manual', 'asr')),
  text TEXT,
  chars INTEGER,
  detail TEXT,
  CHECK ((status = 'ok') = (text IS NOT NULL))
);

CREATE INDEX transcripts_status ON transcripts (status);
