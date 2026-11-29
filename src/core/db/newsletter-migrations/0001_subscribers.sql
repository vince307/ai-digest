-- Newsletter sign-ups (separate newsletter.db, own migration track; created only by the first writer).
-- ISO UTC text times and fixed words only. The address is the only personal datum: it never leaves this file except
-- in the confirmation mail to that address. IF NOT EXISTS: two first writers can both apply this file.
-- The confirm token is stored hashed; the unsubscribe token raw (the digest mail of a later slice rebuilds its link).
CREATE TABLE IF NOT EXISTS subscribers (
  id INTEGER PRIMARY KEY,
  address TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL CHECK (state IN ('pending', 'confirmed')),
  consent_version TEXT NOT NULL,
  created_at TEXT NOT NULL,
  confirm_hash TEXT NOT NULL UNIQUE,
  confirm_expires_at TEXT NOT NULL,
  confirmed_at TEXT,
  unsubscribe_token TEXT NOT NULL UNIQUE,
  last_mail_at TEXT
);
-- No address column: the per-address cap reads subscribers.last_mail_at, the global cap counts these rows.
CREATE TABLE IF NOT EXISTS signup_mails (
  id INTEGER PRIMARY KEY,
  subscriber_id INTEGER,
  sent_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS signup_mails_sent_at ON signup_mails (sent_at);
CREATE INDEX IF NOT EXISTS subscribers_state ON subscribers (state);
