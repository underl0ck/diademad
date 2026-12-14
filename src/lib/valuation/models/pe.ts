import type { Fundamentals, ModelAssumption, ModelResult } from "../types";
import { MODELS } from "../registry";
import { median } from "../math";

export function peModel(f: Fundamentals): ModelResult {
  const meta = MODELS.pe;
  const ttm = f.epsTTM;
  const fwd = f.epsForward;

  // Reject forward estimates that diverge >2.5× from trailing.
  // For B3 tickers, Yahoo occasionally reports forwardEps that appears to be
  // an ADR-derived estimate in the wrong currency or share count. A 2.5×
  // threshold catches these without rejecting plausible one-year growth.
  const forwardPlausible = fwd != null && ttm != null && ttm > 0 && fwd > 0 && fwd <= ttm * 2.5;

  const eps = forwardPlausible ? fwd : ttm;
  const assumptions: ModelAssumption[] = [];

  if (fwd != null && ttm != null && ttm > 0 && fwd > ttm * 2.5) {
    assumptions.push("eps_forward_rejected");
  }

  if (eps <= 0) {
    return { status: "n/a", modelId: "pe", modelName: meta.name, category: meta.category,
      reason: "negative_earnings", detail: `EPS ${eps.toFixed(2)} <= 0`, assumptions };
  }
  const peerMedianPE = median(f.peers.map((p) => p.peRatio ?? NaN));
  if (peerMedianPE === null) {
    return { status: "n/a", modelId: "pe", modelName: meta.name, category: meta.category,
      reason: "missing_inputs", detail: "No valid peer P/E multiples", assumptions };
  }
  const fairValue = eps * peerMedianPE;
  return { status: "ok", modelId: "pe", modelName: meta.name, category: meta.category,
    fairValue, confidence: meta.baseConfidence,
    inputs: { eps, peerMedianPE }, assumptions, asOf: f.asOf };
}
