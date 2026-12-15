CREATE TABLE IF NOT EXISTS yahoo_cooldown (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  cooldown_until INTEGER NOT NULL
);
