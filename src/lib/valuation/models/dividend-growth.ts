import type { Fundamentals, ModelResult } from "../types";
import { MODELS } from "../registry";
import { costOfEquity } from "../math";
import { isBankOrFinancialSector } from "../sectors";

export function dividendGrowthModel(f: Fundamentals): ModelResult {
  const meta = MODELS.dividend_growth;
  const dividendYield = f.currentPrice > 0 ? f.dividendPerShare / f.currentPrice : 0;
  if (dividendYield < 0.02) {
    return { status: "n/a", modelId: "dividend_growth", modelName: meta.name, category: meta.category,
      reason: "low_dividend_yield", detail: `Dividend yield ${(dividendYield * 100).toFixed(2)}% < 2%` };
  }
  if (f.dividendPerShare <= 0.1 || f.payoutRatio <= 0) {
    return { status: "n/a", modelId: "dividend_growth", modelName: meta.name, category: meta.category,
      reason: "no_dividends", detail: "Dividend too small or no payout to support dividend growth model" };
  }
  const r = costOfEquity(f);
  // Conservative forward growth, capped at long-term rate.
  const g = Math.min(f.longTermGrowthRate, 0.04);
  if (r <= g) {
    return { status: "n/a", modelId: "dividend_growth", modelName: meta.name, category: meta.category,
      reason: "growth_exceeds_discount_rate", detail: `r ${r.toFixed(4)} <= g ${g}` };
  }
  const d1 = f.dividendPerShare * (1 + g);
  const rawFairValue = d1 / (r - g);
  const fairValue = isBankOrFinancialSector(f.sector)
    ? Math.min(rawFairValue, f.currentPrice * 3)
    : rawFairValue;
  return { status: "ok", modelId: "dividend_growth", modelName: meta.name, category: meta.category,
    fairValue, confidence: meta.baseConfidence,
    inputs: { dps: f.dividendPerShare, d1, r, g }, asOf: f.asOf };
}
