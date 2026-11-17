-- Team summary share (separate share.db, own migration track; created only by the first generation that passed the chat gate).
-- Times are ISO UTC text. `reason` is a fixed vocabulary, never model or SMTP output. No foreign key: the thread lives in chat.db.
CREATE TABLE shares (
  id INTEGER PRIMARY KEY,
  item_id TEXT NOT NULL,
  thread_id INTEGER NOT NULL,
  language TEXT NOT NULL CHECK (language IN ('en', 'pl')),
  status TEXT NOT NULL CHECK (status IN ('generating', 'draft', 'generation_failed', 'sending', 'sent', 'uncertain')),
  reason TEXT,
  subject TEXT NOT NULL DEFAULT '',
  markdown TEXT NOT NULL DEFAULT '',
  edited INTEGER NOT NULL DEFAULT 0,
  recipients TEXT,
  html TEXT,
  message_id TEXT,
  model TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  send_started_at TEXT,
  sent_at TEXT
);
CREATE INDEX shares_item_thread ON shares (item_id, thread_id, id);
