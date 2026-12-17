CREATE TABLE IF NOT EXISTS usage_events (
  id TEXT PRIMARY KEY,
  ts INTEGER NOT NULL,
  device TEXT NOT NULL,
  session TEXT NOT NULL,
  visit TEXT NOT NULL,
  surface TEXT NOT NULL,
  page TEXT NOT NULL,
  event TEXT NOT NULL,
  active_ms INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS usage_by_time ON usage_events(ts);

CREATE TABLE IF NOT EXISTS verified_signins (
  id TEXT PRIMARY KEY,
  ts INTEGER NOT NULL,
  role TEXT NOT NULL,
  subject TEXT NOT NULL,
  kind TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS signins_by_time ON verified_signins(ts);
