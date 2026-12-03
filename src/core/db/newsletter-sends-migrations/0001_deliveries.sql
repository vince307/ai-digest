-- List-mail deliveries (separate newsletter-sends.db, own migration track; created only by the first writer).
-- One row per edition and subscriber: the subscriber is the sha256 of the unsubscribe token, never an address and
-- never the raw token. Fixed words, ISO UTC text times. IF NOT EXISTS: two first writers can both apply this file.
CREATE TABLE IF NOT EXISTS deliveries (
  edition TEXT NOT NULL,
  subscriber_key TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('started', 'sent', 'rejected')),
  started_at TEXT NOT NULL,
  ended_at TEXT,
  smtp INTEGER,
  PRIMARY KEY (edition, subscriber_key)
);
