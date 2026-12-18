import type { Fundamentals, ModelResult } from "../types";
import { MODELS } from "../registry";
import { costOfEquity } from "../math";
import { isBankOrFinancialSector } from "../sectors";
import { normalizeDividendInput } from "./dividend-input";

export function dividendMultistageModel(f: Fundamentals): ModelResult {
  const meta = MODELS.dividend_multistage;
  const normalizedDividend = normalizeDividendInput(f);
  const dividendPerShare = normalizedDividend.dividendPerShare;
  const dividendYield = f.currentPrice > 0 ? dividendPerShare / f.currentPrice : 0;
  if (dividendYield < 0.02) {
    return { status: "n/a", modelId: meta.id, modelName: meta.name, category: meta.category,
      reason: "low_dividend_yield", detail: `Dividend yield ${(dividendYield * 100).toFixed(2)}% is below the 2% model threshold` };
  }
  if (dividendPerShare <= 0.1 || f.payoutRatio <= 0) {
    return { status: "n/a", modelId: meta.id, modelName: meta.name, category: meta.category,
      reason: "no_dividends", detail: "Dividend too small or no payout to support multistage dividend model" };
  }
  const r = costOfEquity(f);
  const g1 = Math.min(f.dividendGrowthRate5Y, 0.15);
  const g2 = Math.min(f.longTermGrowthRate, 0.04);
  if (r <= g2) {
    return { status: "n/a", modelId: meta.id, modelName: meta.name, category: meta.category,
      reason: "growth_exceeds_discount_rate", detail: `r ${r.toFixed(4)} <= g2 ${g2}` };
  }
  const stage1Years = 5;
  let pvStage1 = 0;
  let dividend = dividendPerShare;
  for (let t = 1; t <= stage1Years; t++) {
    dividend *= 1 + g1;
    pvStage1 += dividend / Math.pow(1 + r, t);
  }
  const d6 = dividend * (1 + g2);
  const pvTerminal = (d6 / (r - g2)) / Math.pow(1 + r, stage1Years);
  const rawFairValue = pvStage1 + pvTerminal;
  const fairValue = isBankOrFinancialSector(f.sector)
    ? Math.min(rawFairValue, f.currentPrice * 3)
    : rawFairValue;
  return { status: "ok", modelId: meta.id, modelName: meta.name, category: meta.category,
    fairValue, confidence: meta.baseConfidence,
    inputs: {
      dps: dividendPerShare,
      ...(normalizedDividend.assumptions.length > 0 ? { rawDps: f.dividendPerShare } : {}),
      g1, g2, r, pvStage1, pvTerminal, stage1Years,
    },
    assumptions: normalizedDividend.assumptions,
    asOf: f.asOf };
}
