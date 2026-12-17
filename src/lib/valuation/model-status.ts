import type { ModelResult, NaReason, NaReasonCategory } from "./types";

export const NA_REASON_CATEGORY_LABELS: Record<NaReasonCategory, string> = {
  excluded_by_sector: "Excluded by sector",
  missing_data: "Missing data",
  missing_peers: "Missing peers",
  model_constraint: "Model constraint",
};

export function classifyNaReason(reason: NaReason, detail: string): NaReasonCategory {
  switch (reason) {
    case "invalid_for_financials":
    case "not_applicable_sector":
    case "not_asset_heavy":
      return "excluded_by_sector";
    case "missing_inputs":
      return /peer|multiple/i.test(detail) ? "missing_peers" : "missing_data";
    case "negative_earnings":
    case "negative_fcf":
    case "insufficient_history":
    case "currency_mismatch":
      return "missing_data";
    default:
      return "model_constraint";
  }
}

export function withNaReasonCategories(results: ModelResult[]): ModelResult[] {
  return results.map((result) =>
    result.status === "n/a"
      ? {
          ...result,
          reasonCategory: result.reasonCategory ?? classifyNaReason(result.reason, result.detail),
        }
      : result
  );
}
