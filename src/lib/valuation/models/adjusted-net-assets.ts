import type { Fundamentals, ModelResult } from "../types";
import { MODELS } from "../registry";
import { isAssetHeavyFinancialSector, isHoldingCompanySector } from "../sectors";

export function adjustedNetAssetsModel(f: Fundamentals): ModelResult {
  const meta = MODELS.adjusted_net_assets;
  if (!isAssetHeavyFinancialSector(f.sector)) {
    return { status: "n/a", modelId: "adjusted_net_assets", modelName: meta.name, category: meta.category,
      reason: "not_asset_heavy", detail: `Sector '${f.sector}' is not asset-heavy/financial` };
  }
  if (f.totalEquity <= 0) {
    return { status: "n/a", modelId: "adjusted_net_assets", modelName: meta.name, category: meta.category,
      reason: "missing_inputs", detail: `Book equity ${f.totalEquity} <= 0` };
  }
  const bvps = f.totalEquity / f.sharesOutstanding;
  const fairValue = bvps * 0.9;
  const confidence = isHoldingCompanySector(f.sector)
    ? Math.min(0.9, meta.baseConfidence + 0.3)
    : meta.baseConfidence;
  return { status: "ok", modelId: "adjusted_net_assets", modelName: meta.name, category: meta.category,
    fairValue, confidence,
    inputs: { bvps, haircut: 0.1 }, asOf: f.asOf };
}
