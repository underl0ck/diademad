import type { ModelResult, ConsensusFairValue, ModelCategory } from "./types";

type Ok = Extract<ModelResult, { status: "ok" }>;
type FamilyMedians = Record<ModelCategory, number | null>;

const FAMILIES: ModelCategory[] = [
  "cash_flow",
  "earnings",
  "multiple",
  "dividend",
  "asset",
  "market",
];

function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function emptyFamilyMedians(): FamilyMedians {
  return {
    cash_flow: null,
    earnings: null,
    multiple: null,
    dividend: null,
    asset: null,
    market: null,
  };
}

function stdDevOf(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

export function buildConsensus(
  results: ModelResult[],
  currentPrice: number,
  _opts?: { sector?: string },
): ConsensusFairValue {
  const ok = results.filter((r): r is Ok => r.status === "ok");
  const na = results.filter((r): r is Extract<ModelResult, { status: "n/a" }> => r.status === "n/a");

  const excluded = na.map((r) => ({ id: r.modelId, reason: r.reason }));
  const includedModels = ok.map((r) => r.modelId);
  const familyMedians = emptyFamilyMedians();

  for (const family of FAMILIES) {
    familyMedians[family] = medianOf(
      ok.filter((r) => r.category === family).map((r) => r.fairValue),
    );
  }

  const familyValues = FAMILIES
    .map((family) => familyMedians[family])
    .filter((value): value is number => value !== null);

  if (familyValues.length === 0) {
    return {
      fairValue: 0,
      median: 0,
      mean: 0,
      stdDev: 0,
      spread: 0,
      certainty: "low",
      applicableCount: 0,
      totalCount: results.length,
      varianceVsPrice: 0,
      includedModels: [],
      excluded,
      familyMedians,
    };
  }

  const mean = familyValues.reduce((a, b) => a + b, 0) / familyValues.length;
  const median = medianOf(familyValues) ?? 0;
  const stdDev = stdDevOf(familyValues);

  const min = Math.min(...familyValues);
  const max = Math.max(...familyValues);
  const spread = min > 0 ? max / min : 0;

  const clamped = Math.max(0.2 * currentPrice, Math.min(5 * currentPrice, mean));
  const varianceVsPrice = currentPrice > 0 ? (clamped - currentPrice) / currentPrice : 0;
  const certainty: "high" | "medium" | "low" =
    spread < 1.5 ? "high" : spread < 3.0 ? "medium" : "low";

  return {
    fairValue: clamped,
    median,
    mean,
    stdDev,
    spread,
    certainty,
    applicableCount: ok.length,
    totalCount: results.length,
    varianceVsPrice,
    includedModels,
    excluded,
    familyMedians,
  };
}
