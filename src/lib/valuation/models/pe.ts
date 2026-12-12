import type { Fundamentals, ModelResult } from "../types";
import { MODELS } from "../registry";
import { median } from "../math";

export function peModel(f: Fundamentals): ModelResult {
  const meta = MODELS.pe;
  const eps = f.epsForward ?? f.epsTTM;
  if (eps <= 0) {
    return { status: "n/a", modelId: "pe", modelName: meta.name, category: meta.category,
      reason: "negative_earnings", detail: `EPS ${eps.toFixed(2)} <= 0` };
  }
  const peerMedianPE = median(f.peers.map((p) => p.peRatio ?? NaN));
  if (peerMedianPE === null) {
    return { status: "n/a", modelId: "pe", modelName: meta.name, category: meta.category,
      reason: "missing_inputs", detail: "No valid peer P/E multiples" };
  }
  const fairValue = eps * peerMedianPE;
  return { status: "ok", modelId: "pe", modelName: meta.name, category: meta.category,
    fairValue, confidence: meta.baseConfidence,
    inputs: { eps, peerMedianPE }, asOf: f.asOf };
}
