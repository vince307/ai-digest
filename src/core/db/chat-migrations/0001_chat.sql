-- Item chat (separate chat.db, own migration track; written only by the portal's chat turn).
-- Times are ISO UTC text. Reasons are a fixed vocabulary (run_active, limit, budget, window, stopped,
-- disconnected, error, auth), never model or engine output.
CREATE TABLE threads (
  id INTEGER PRIMARY KEY,
  item_id TEXT NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 1 AND 80),
  pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX threads_item_order ON threads (item_id, pinned DESC, updated_at DESC);
CREATE TABLE messages (
  id INTEGER PRIMARY KEY,
  thread_id INTEGER NOT NULL REFERENCES threads (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  reply_to INTEGER REFERENCES messages (id),
  content TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('complete', 'streaming', 'stopped', 'interrupted', 'error', 'paused')),
  reason TEXT,
  model TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX messages_thread ON messages (thread_id, id);
CREATE INDEX messages_created ON messages (created_at);
CREATE TABLE chat_pause (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  until TEXT NOT NULL,
  reason TEXT NOT NULL,
  set_at TEXT NOT NULL
);
