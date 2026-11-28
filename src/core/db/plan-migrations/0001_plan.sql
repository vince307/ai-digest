-- Plan-window readings (separate plan.db, own migration track; created only by the first recorded reading).
-- Numbers and fixed words only. Times are ISO UTC text; `observed_at` is when the call saw the figure.
-- `utilization` is a 0-1 fraction. IF NOT EXISTS: two first writers can both apply this file.
CREATE TABLE IF NOT EXISTS readings (
  id INTEGER PRIMARY KEY,
  observed_at TEXT NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('summarise', 'summarise_post', 'chat', 'share', 'preview')),
  window TEXT NOT NULL CHECK (window IN ('five_hour', 'seven_day')),
  utilization REAL NOT NULL CHECK (utilization >= 0),
  resets_at TEXT NOT NULL,
  status TEXT,
  origin TEXT NOT NULL CHECK (origin IN ('unified', 'top_level'))
);
CREATE INDEX IF NOT EXISTS readings_window_at ON readings (window, observed_at);
