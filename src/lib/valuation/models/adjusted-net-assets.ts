import type { Fundamentals, ModelResult } from "../types";
import { MODELS } from "../registry";

export function adjustedNetAssetsModel(f: Fundamentals): ModelResult {
  const meta = MODELS.adjusted_net_assets;
  // TODO: Distinguish holding companies (ITSA4, multi-stake entities)
  // from pure-play banks (ITUB4, BBDC4, BBAS3). Adjusted Net Assets applies more
  // strongly to the former. Current rule treats both as "Financials"
  // for simplicity — a refined taxonomy is a future enhancement.
  if (f.sector !== "Financials") {
    return { status: "n/a", modelId: "adjusted_net_assets", modelName: meta.name, category: meta.category,
      reason: "not_asset_heavy", detail: `Sector '${f.sector}' is not asset-heavy/financial` };
  }
  if (f.totalEquity <= 0) {
    return { status: "n/a", modelId: "adjusted_net_assets", modelName: meta.name, category: meta.category,
      reason: "missing_inputs", detail: `Book equity ${f.totalEquity} <= 0` };
  }
  const bvps = f.totalEquity / f.sharesOutstanding;
  // 10% haircut for typical intangible overstatement in book values.
  const fairValue = bvps * 0.9;
  return { status: "ok", modelId: "adjusted_net_assets", modelName: meta.name, category: meta.category,
    fairValue, confidence: meta.baseConfidence,
    inputs: { bvps, haircut: 0.1 }, asOf: f.asOf };
}
