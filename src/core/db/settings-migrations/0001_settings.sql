-- Settings (separate settings.db, own migration track; created only by a settings write, never by a reader).
-- Times are ISO UTC text. `previews` holds no prompt, item or output text: only what the daily budget and the stale
-- settle need. Settings keys: model, active_summarise, active_summarise_post (a version id or 'default').
CREATE TABLE prompt_versions (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('summarise', 'summarise-post')),
  text TEXT NOT NULL,
  sha256 TEXT NOT NULL,
  origin TEXT NOT NULL CHECK (origin IN ('save', 'restore')),
  restored_from INTEGER,
  created_at TEXT NOT NULL
);
CREATE INDEX prompt_versions_kind ON prompt_versions (kind, id);
CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE previews (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL,
  model TEXT NOT NULL,
  prompt_sha256 TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('running', 'done', 'failed', 'stopped', 'paused', 'interrupted')),
  started_at TEXT NOT NULL,
  ended_at TEXT
);
CREATE INDEX previews_started ON previews (started_at);
