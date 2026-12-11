import type { Fundamentals, ModelResult, ConsensusFairValue } from "./valuation/types";

export type MethodologyTickerPayload = {
  ticker: string;
  fundamentals: Fundamentals;
  consensus: ConsensusFairValue & { categoryWeights?: Record<string, number> };
  results: ModelResult[];
};

export type MethodologyPayload = MethodologyTickerPayload[];

export function fmtBrl(v: number): string {
  return `R$${v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function fmtPct(v: number): string {
  return `${(v * 100).toFixed(2)}%`;
}
