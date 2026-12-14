CREATE TABLE IF NOT EXISTS yahoo_crumb (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  crumb TEXT NOT NULL,
  cookie TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);
