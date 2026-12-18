import type { Fundamentals, ModelResult } from "../types";
import { MODELS } from "../registry";
import { costOfEquity } from "../math";
import { isBankOrFinancialSector } from "../sectors";
import { normalizeDividendInput } from "./dividend-input";

export function ddmModel(f: Fundamentals): ModelResult {
  const meta = MODELS.ddm;
  const normalizedDividend = normalizeDividendInput(f);
  const dividendPerShare = normalizedDividend.dividendPerShare;
  const dividendYield = f.currentPrice > 0 ? dividendPerShare / f.currentPrice : 0;
  if (dividendYield < 0.02) {
    return { status: "n/a", modelId: "ddm", modelName: meta.name, category: meta.category,
      reason: "low_dividend_yield", detail: `Dividend yield ${(dividendYield * 100).toFixed(2)}% is below the 2% model threshold` };
  }
  if (dividendPerShare <= 0.1 || f.payoutRatio <= 0) {
    return { status: "n/a", modelId: "ddm", modelName: meta.name, category: meta.category,
      reason: "no_dividends", detail: "Dividend too small or no payout to support DDM" };
  }
  const r = costOfEquity(f);
  // v1: cap perpetual growth at 5%. Day 3 will replace this with a two-stage model.
  const g = Math.min(f.dividendGrowthRate5Y, 0.05);
  if (r - g <= 0) {
    return { status: "n/a", modelId: "ddm", modelName: meta.name, category: meta.category,
      reason: "growth_exceeds_discount_rate", detail: `r=${r.toFixed(3)} <= g=${g.toFixed(3)}` };
  }
  const d1 = dividendPerShare * (1 + g);
  const rawFairValue = d1 / (r - g);
  const fairValue = isBankOrFinancialSector(f.sector)
    ? Math.min(rawFairValue, f.currentPrice * 3)
    : rawFairValue;
  return { status: "ok", modelId: "ddm", modelName: meta.name, category: meta.category,
    fairValue, confidence: meta.baseConfidence,
    inputs: {
      dps: dividendPerShare,
      ...(normalizedDividend.assumptions.length > 0 ? { rawDps: f.dividendPerShare } : {}),
      d1, r, g,
    },
    assumptions: normalizedDividend.assumptions,
    asOf: f.asOf };
}
