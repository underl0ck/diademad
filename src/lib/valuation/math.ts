import {
  COST_OF_DEBT_SPREAD,
  STATUTORY_MARGINAL_TAX_RATE,
} from "./rates";

export function median(values: number[]): number | null {
  const clean = values.filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (clean.length === 0) return null;
  const mid = Math.floor(clean.length / 2);
  return clean.length % 2 === 0 ? (clean[mid - 1] + clean[mid]) / 2 : clean[mid];
}

export function costOfEquity(f: { riskFreeRate: number; beta: number; equityRiskPremium: number }) {
  return f.riskFreeRate + f.beta * f.equityRiskPremium;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function observedCostOfDebtPreTax(f: {
  interestExpenseTTM: number;
  totalDebt: number;
}): number | null {
  if (!(Number.isFinite(f.interestExpenseTTM) && f.interestExpenseTTM > 0)) return null;
  if (!(Number.isFinite(f.totalDebt) && f.totalDebt > 0)) return null;
  return f.interestExpenseTTM / f.totalDebt;
}

// Policy cost of debt: pre-tax risk-free rate + flat spread, then a single
// statutory tax shield. Observed interest/debt is disclosure only and never
// fabricates a rate (missing interest yields null in observedPreTax).
export function costOfDebt(f: {
  riskFreeRate: number;
  interestExpenseTTM?: number;
  totalDebt?: number;
}): {
  value: number;
  raw: number;
  preTax: number;
  spread: number;
  observedPreTax: number | null;
  clamped: boolean;
} {
  const preTax = f.riskFreeRate + COST_OF_DEBT_SPREAD;
  const afterTax = preTax * (1 - STATUTORY_MARGINAL_TAX_RATE);
  const observedPreTax =
    typeof f.interestExpenseTTM === "number" && typeof f.totalDebt === "number"
      ? observedCostOfDebtPreTax({
          interestExpenseTTM: f.interestExpenseTTM,
          totalDebt: f.totalDebt,
        })
      : null;
  return {
    value: afterTax,
    raw: afterTax,
    preTax,
    spread: COST_OF_DEBT_SPREAD,
    observedPreTax,
    clamped: false,
  };
}

export function waccFor(f: {
  marketCap: number;
  totalDebt: number;
  interestExpenseTTM: number;
  riskFreeRate: number;
  beta: number;
  equityRiskPremium: number;
}): number {
  const E = f.marketCap;
  const D = f.totalDebt;
  const re = f.riskFreeRate + f.beta * f.equityRiskPremium;
  const rd = costOfDebt(f).value;
  return (E / (E + D)) * re + (D / (E + D)) * rd;
}
