import type { Fundamentals, ModelResult } from "../types";
import { MODELS } from "../registry";
import { costOfEquity } from "../math";
import { isBankOrFinancialSector } from "../sectors";
import { normalizeDividendInput } from "./dividend-input";

export function dividendGrowthModel(f: Fundamentals): ModelResult {
  const meta = MODELS.dividend_growth;
  const normalizedDividend = normalizeDividendInput(f);
  const dividendPerShare = normalizedDividend.dividendPerShare;
  const dividendYield = f.currentPrice > 0 ? dividendPerShare / f.currentPrice : 0;
  if (dividendYield < 0.02) {
    return { status: "n/a", modelId: "dividend_growth", modelName: meta.name, category: meta.category,
      reason: "low_dividend_yield", detail: `Dividend yield ${(dividendYield * 100).toFixed(2)}% is below the 2% model threshold` };
  }
  if (dividendPerShare <= 0.1 || f.payoutRatio <= 0) {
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
  const d1 = dividendPerShare * (1 + g);
  const rawFairValue = d1 / (r - g);
  const fairValue = isBankOrFinancialSector(f.sector)
    ? Math.min(rawFairValue, f.currentPrice * 3)
    : rawFairValue;
  return { status: "ok", modelId: "dividend_growth", modelName: meta.name, category: meta.category,
    fairValue, confidence: meta.baseConfidence,
    inputs: {
      dps: dividendPerShare,
      ...(normalizedDividend.assumptions.length > 0 ? { rawDps: f.dividendPerShare } : {}),
      d1, r, g,
    },
    assumptions: normalizedDividend.assumptions,
    asOf: f.asOf };
}
