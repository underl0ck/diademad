CREATE TABLE IF NOT EXISTS valuation_history (
  ticker TEXT NOT NULL,
  date TEXT NOT NULL,
  intrinsic_fair_value REAL NOT NULL,
  raw_family_average REAL,
  currency TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (ticker, date)
);
