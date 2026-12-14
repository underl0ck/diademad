import type { Fundamentals, ModelResult, ConsensusFairValue } from "./valuation/types";
import { fmtCurrency } from "./format";

export type MethodologyTickerPayload = {
  ticker: string;
  fundamentals: Fundamentals;
  consensus: ConsensusFairValue & { categoryWeights?: Record<string, number> };
  results: ModelResult[];
};

export type MethodologyPayload = MethodologyTickerPayload[];

export function fmtBrl(v: number): string {
  return fmtCurrency(v, "BRL");
}

