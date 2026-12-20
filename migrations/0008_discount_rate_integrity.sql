ALTER TABLE valuation_history ADD COLUMN methodology_version TEXT;
ALTER TABLE valuation_history ADD COLUMN fundamentals_source TEXT;
ALTER TABLE valuation_history ADD COLUMN risk_free_rate REAL;
ALTER TABLE valuation_history ADD COLUMN risk_free_rate_as_of TEXT;
ALTER TABLE valuation_history ADD COLUMN equity_risk_premium REAL;
ALTER TABLE valuation_history ADD COLUMN beta REAL;
ALTER TABLE valuation_history ADD COLUMN cost_of_equity REAL;
ALTER TABLE valuation_history ADD COLUMN cost_of_debt_after_tax REAL;
ALTER TABLE valuation_history ADD COLUMN wacc REAL;
ALTER TABLE valuation_history ADD COLUMN terminal_growth REAL;

CREATE TABLE IF NOT EXISTS macro_rates (
  currency TEXT PRIMARY KEY,
  risk_free_rate REAL NOT NULL,
  as_of TEXT NOT NULL,
  source TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

INSERT OR IGNORE INTO macro_rates (currency, risk_free_rate, as_of, source, updated_at)
VALUES ('BRL', 0.1375, '2026-12-09', 'BCB Copom decision (interim, manually maintained)', 1796774400000);
