interface D1Stmt {
  bind(...values: unknown[]): D1Stmt;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<unknown>;
  all<T = unknown>(): Promise<{ results?: T[] }>;
}

export interface D1Like {
  prepare(sql: string): D1Stmt;
}

export interface ValuationHistoryRow {
  ticker: string;
  date: string;
  intrinsic_fair_value: number;
  raw_family_average: number | null;
  currency: string;
  created_at: number;
  updated_at: number;
}

export async function recordValuationHistory(
  db: D1Like,
  ticker: string,
  consensus: { intrinsicFairValue: number; mean?: number | null },
  fundamentals: { currency: string },
): Promise<void> {
  const date = new Date().toISOString().slice(0, 10);
  const now = Date.now();
  await db
    .prepare(
      `INSERT INTO valuation_history
        (ticker, date, intrinsic_fair_value, raw_family_average, currency, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(ticker, date) DO UPDATE SET
        intrinsic_fair_value = excluded.intrinsic_fair_value,
        raw_family_average = excluded.raw_family_average,
        updated_at = excluded.updated_at`
    )
    .bind(
      ticker,
      date,
      consensus.intrinsicFairValue,
      consensus.mean ?? null,
      fundamentals.currency,
      now,
      now,
    )
    .run();
}

export async function getValuationHistory(
  db: D1Like,
  ticker: string,
): Promise<Array<{ date: string; intrinsicFairValue: number; rawFamilyAverage: number | null }>> {
  const result = await db
    .prepare(
      "SELECT date, intrinsic_fair_value, raw_family_average FROM valuation_history WHERE ticker = ? ORDER BY date ASC"
    )
    .bind(ticker)
    .all<{ date: string; intrinsic_fair_value: number; raw_family_average: number | null }>();

  return (result.results ?? []).map((r) => ({
    date: r.date,
    intrinsicFairValue: r.intrinsic_fair_value,
    rawFamilyAverage: r.raw_family_average,
  }));
}
