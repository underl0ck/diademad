import type { Fundamentals, ModelAssumption } from "../types";

export interface DividendInput {
  dividendPerShare: number;
  assumptions: ModelAssumption[];
}

export function normalizeDividendInput(f: Fundamentals): DividendInput {
  if (!(f.payoutRatio > 1)) {
    return { dividendPerShare: f.dividendPerShare, assumptions: [] };
  }

  const earningsCap = Math.max(0, f.epsTTM);
  const dividendPerShare = Math.min(f.dividendPerShare, earningsCap);
  return {
    dividendPerShare,
    assumptions: ["dividend_normalized_for_sustainability"],
  };
}
