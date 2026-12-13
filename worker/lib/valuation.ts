import type { Fundamentals, ModelResult } from "../../src/lib/valuation/types";
import {
  analystConsensusModel,
  pbModel,
  peModel,
  runAllModels,
} from "../../src/lib/valuation/models";
import { withNaReasonCategories } from "../../src/lib/valuation/model-status";

export function isBdrTicker(ticker: string): boolean {
  return /3[2-5]$/.test(ticker.toUpperCase().replace(/\.SA$/i, ""));
}

export function runTickerModels(ticker: string, fundamentals: Fundamentals): ModelResult[] {
  if (!isBdrTicker(ticker)) return runAllModels(fundamentals);
  return withNaReasonCategories([
    peModel(fundamentals),
    pbModel(fundamentals),
    analystConsensusModel(fundamentals),
  ]);
}
