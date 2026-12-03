CREATE TABLE IF NOT EXISTS asset_snapshots (
  snapshot_key TEXT PRIMARY KEY,
  record_json TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
