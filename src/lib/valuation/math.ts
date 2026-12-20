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

// Sanity bounds for Brazilian-real after-tax cost of debt. BRL interest
// expense is frequently missing (mapped to 0) or distorted for financials
// (funding costs on deposits), which otherwise produces extreme WACC values.
export const BRL_COST_OF_DEBT_FLOOR = 0.03;
export const BRL_COST_OF_DEBT_CEILING = 0.15;

export function costOfDebt(f: {
  currency?: string;
  interestExpenseTTM: number;
  totalDebt: number;
  effectiveTaxRate: number;
}): { value: number; raw: number; clamped: boolean } {
  const raw = (f.interestExpenseTTM / Math.max(f.totalDebt, 1)) * (1 - f.effectiveTaxRate);
  if (f.currency?.trim().toUpperCase() === "BRL") {
    const value = clamp(raw, BRL_COST_OF_DEBT_FLOOR, BRL_COST_OF_DEBT_CEILING);
    return { value, raw, clamped: value !== raw };
  }
  return { value: raw, raw, clamped: false };
}

export function waccFor(f: {
  currency?: string;
  marketCap: number;
  totalDebt: number;
  interestExpenseTTM: number;
  effectiveTaxRate: number;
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
