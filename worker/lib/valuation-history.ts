import type { D1Like } from "./db";
import type { ValuationAssumptions } from "../../src/lib/valuation/types";

export interface ValuationHistoryPoint {
  date: string;
  intrinsicFairValue: number;
  rawFamilyAverage: number | null;
  methodologyVersion: string | null;
  fundamentalsSource: string | null;
  riskFreeRate: number | null;
  riskFreeRateAsOf: string | null;
  equityRiskPremium: number | null;
  beta: number | null;
  costOfEquity: number | null;
  costOfDebtAfterTax: number | null;
  wacc: number | null;
  terminalGrowth: number | null;
}

type ValuationHistoryRow = {
  date: string;
  intrinsic_fair_value: number;
  raw_family_average: number | null;
  methodology_version: string | null;
  fundamentals_source: string | null;
  risk_free_rate: number | null;
  risk_free_rate_as_of: string | null;
  equity_risk_premium: number | null;
  beta: number | null;
  cost_of_equity: number | null;
  cost_of_debt_after_tax: number | null;
  wacc: number | null;
  terminal_growth: number | null;
};

function numberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

export async function recordValuationHistory(
  db: D1Like,
  ticker: string,
  consensus: {
    intrinsicFairValue: number | null;
    mean?: number | null;
    headlineStatus?: "ok" | "withheld";
  },
  fundamentals: {
    currency: string;
    source?: string;
    assumptions?: ValuationAssumptions;
  },
): Promise<void> {
  if (consensus.headlineStatus === "withheld") return;
  const date = new Date().toISOString().slice(0, 10);
  const now = Date.now();
  const a = fundamentals.assumptions;
  const costOfDebtAfterTax =
    a && a.costOfDebtApplicable ? a.costOfDebt : null;

  await db
    .prepare(
      `INSERT INTO valuation_history
        (ticker, date, intrinsic_fair_value, raw_family_average, currency,
         methodology_version, fundamentals_source, risk_free_rate, risk_free_rate_as_of,
         equity_risk_premium, beta, cost_of_equity, cost_of_debt_after_tax, wacc, terminal_growth,
         created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(ticker, date) DO UPDATE SET
        intrinsic_fair_value = excluded.intrinsic_fair_value,
        raw_family_average = excluded.raw_family_average,
        methodology_version = excluded.methodology_version,
        fundamentals_source = excluded.fundamentals_source,
        risk_free_rate = excluded.risk_free_rate,
        risk_free_rate_as_of = excluded.risk_free_rate_as_of,
        equity_risk_premium = excluded.equity_risk_premium,
        beta = excluded.beta,
        cost_of_equity = excluded.cost_of_equity,
        cost_of_debt_after_tax = excluded.cost_of_debt_after_tax,
        wacc = excluded.wacc,
        terminal_growth = excluded.terminal_growth,
        updated_at = excluded.updated_at`
    )
    .bind(
      ticker,
      date,
      consensus.intrinsicFairValue,
      consensus.mean ?? null,
      fundamentals.currency,
      a?.methodologyVersion ?? null,
      fundamentals.source ?? null,
      a?.riskFreeRate ?? null,
      a?.riskFreeRateAsOf ?? null,
      a?.equityRiskPremium ?? null,
      a?.beta ?? null,
      a?.costOfEquity ?? null,
      costOfDebtAfterTax,
      a?.wacc ?? null,
      a?.terminalGrowth ?? null,
      now,
      now,
    )
    .run();
}

export async function getValuationHistory(
  db: D1Like,
  ticker: string,
): Promise<ValuationHistoryPoint[]> {
  const result = await db
    .prepare(
      `SELECT date, intrinsic_fair_value, raw_family_average,
              methodology_version, fundamentals_source, risk_free_rate,
              risk_free_rate_as_of, equity_risk_premium, beta, cost_of_equity,
              cost_of_debt_after_tax, wacc, terminal_growth
       FROM valuation_history WHERE ticker = ? ORDER BY date ASC`
    )
    .bind(ticker)
    .all<ValuationHistoryRow>();

  return (result.results ?? []).map((r) => ({
    date: r.date,
    intrinsicFairValue: r.intrinsic_fair_value,
    rawFamilyAverage: numberOrNull(r.raw_family_average),
    methodologyVersion: stringOrNull(r.methodology_version),
    fundamentalsSource: stringOrNull(r.fundamentals_source),
    riskFreeRate: numberOrNull(r.risk_free_rate),
    riskFreeRateAsOf: stringOrNull(r.risk_free_rate_as_of),
    equityRiskPremium: numberOrNull(r.equity_risk_premium),
    beta: numberOrNull(r.beta),
    costOfEquity: numberOrNull(r.cost_of_equity),
    costOfDebtAfterTax: numberOrNull(r.cost_of_debt_after_tax),
    wacc: numberOrNull(r.wacc),
    terminalGrowth: numberOrNull(r.terminal_growth),
  }));
}
