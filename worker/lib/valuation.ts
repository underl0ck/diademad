import type { Fundamentals, ModelId, ModelResult } from "../../src/lib/valuation/types";
import {
  analystConsensusModel,
  pbModel,
  peModel,
  runAllModels,
} from "../../src/lib/valuation/models";
import { withNaReasonCategories } from "../../src/lib/valuation/model-status";

// Models that use only trading-currency (USD for ADRs) inputs and are
// safe to run when the reporting currency differs from the trading
// currency. Everything else (DCF, FCF, earnings-based multiples, asset
// models, EV multiples) consumes reporting-currency financials and is
// excluded for currency-mismatched tickers.
const CURRENCY_MISMATCH_SAFE_MODELS: Set<ModelId> = new Set([
  "pe",
  "cap_earnings",
  "ddm",
  "dividend_growth",
  "dividend_multistage",
]);

// Exclusion priority for currency-mismatched ADRs: a structural sector
// exclusion is intrinsic to the model and stays visible; otherwise a
// reporting-currency model is excluded for currency_mismatch even if it
// already failed for a downstream constraint (e.g. WACC <= g artifacts).
const SECTOR_EXCLUSION_REASONS = new Set([
  "invalid_for_financials",
  "not_applicable_sector",
  "not_asset_heavy",
]);

function applyCurrencyMismatchExclusion(
  results: ModelResult[],
  fundamentals: Fundamentals,
): ModelResult[] {
  const { currency, reportingCurrency } = fundamentals;
  const mismatch = reportingCurrency != null && reportingCurrency !== currency;
  if (!mismatch) return results;

  return results.map((result) => {
    if (CURRENCY_MISMATCH_SAFE_MODELS.has(result.modelId)) return result;
    if (result.status === "n/a" && SECTOR_EXCLUSION_REASONS.has(result.reason)) {
      return result;
    }
    return {
      status: "n/a",
      modelId: result.modelId,
      modelName: result.modelName,
      category: result.category,
      reason: "currency_mismatch",
      detail: `Currency mismatch — reporting in ${reportingCurrency}, trading in ${currency}; model uses reporting-currency inputs`,
      reasonCategory: "missing_data",
    };
  });
}

export function isBdrTicker(ticker: string): boolean {
  return /3[2-5]$/.test(ticker.toUpperCase().replace(/\.SA$/i, ""));
}

export function runTickerModels(ticker: string, fundamentals: Fundamentals): ModelResult[] {
  if (!isBdrTicker(ticker)) {
    const results = runAllModels(fundamentals);
    return withNaReasonCategories(applyCurrencyMismatchExclusion(results, fundamentals));
  }
  return withNaReasonCategories([
    peModel(fundamentals),
    pbModel(fundamentals),
    analystConsensusModel(fundamentals),
  ]);
}
