import type { ModelResult, ConsensusFairValue, ModelCategory } from "./types";
import { BANKS, isFinancialSector } from "./sectors";

type Ok = Extract<ModelResult, { status: "ok" }>;

function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function trimmedItems<T extends { fairValue: number }>(items: T[], trimRatio = 0.15): T[] {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => a.fairValue - b.fairValue);
  if (sorted.length < 4) return sorted;
  const trimCount = Math.floor(sorted.length * trimRatio);
  const start = Math.min(trimCount, Math.floor((sorted.length - 1) / 2));
  const end = Math.max(sorted.length - trimCount, start + 1);
  const trimmed = sorted.slice(start, end);
  return trimmed.length > 0 ? trimmed : sorted;
}

function categoryMultiplier(category: ModelCategory, sector: string | undefined): number {
  if (!sector || !isFinancialSector(sector)) return 1.0;
  if (category === "asset") return sector === BANKS ? 1.0 : 2.0;
  if (category === "earnings" || category === "multiple") return 1.5;
  return 1.0;
}

export function buildConsensus(
  results: ModelResult[],
  currentPrice: number,
  opts?: { sector?: string },
): ConsensusFairValue & { categoryWeights: Record<string, number> } {
  const ok = results.filter((r): r is Ok => r.status === "ok");
  const na = results.filter((r): r is Extract<ModelResult, { status: "n/a" }> => r.status === "n/a");

  const excluded = na.map((r) => ({ id: r.modelId, reason: r.reason }));
  const includedModels = ok.map((r) => r.modelId);

  const categoryWeights: Record<string, number> = {};
  for (const r of ok) {
    categoryWeights[r.category] = categoryMultiplier(r.category, opts?.sector);
  }

  if (ok.length === 0) {
    return {
      fairValue: 0, median: 0, mean: 0, stdDev: 0, spread: 0, certainty: "low",
      applicableCount: 0, totalCount: results.length, varianceVsPrice: 0,
      includedModels: [], excluded, categoryWeights,
    };
  }

  const values = ok.map((r) => r.fairValue);
  const median = medianOf(values) ?? 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  const stdDev = Math.sqrt(variance);

  const min = Math.min(...values);
  const max = Math.max(...values);
  const spread = min > 0 ? max / min : 0;

  // Trim top/bottom 15% outliers, then compute confidence*category-weighted mean of the middle 70%.
  const trimmed = trimmedItems(ok, 0.15);
  const weightOf = (r: Ok) => Math.max(0, r.confidence) * categoryMultiplier(r.category, opts?.sector);
  const weightSum = trimmed.reduce((s, r) => s + weightOf(r), 0);
  const weightedMean =
    weightSum > 0
      ? trimmed.reduce((s, r) => s + r.fairValue * weightOf(r), 0) / weightSum
      : mean;

  const clamped = Math.max(0.2 * currentPrice, Math.min(5 * currentPrice, weightedMean));
  const varianceVsPrice = currentPrice > 0 ? (clamped - currentPrice) / currentPrice : 0;

  const certainty: "high" | "medium" | "low" =
    spread <= 1.20 ? "high" : spread <= 1.75 ? "medium" : "low";

  return {
    fairValue: clamped, median, mean, stdDev, spread, certainty,
    applicableCount: ok.length, totalCount: results.length,
    varianceVsPrice, includedModels, excluded, categoryWeights,
  };
}
