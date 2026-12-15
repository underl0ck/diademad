import type { Fundamentals, ModelAssumption, ModelResult } from "../types";
import { median, waccFor } from "../math";
import type { ModelMeta } from "../registry";
import { isFinancialSector } from "../sectors";

export type TerminalMethod = "growth" | "revenue" | "ebitda";
export interface DcfConfig { years: 5 | 10; terminalMethod: TerminalMethod; }

export function fcfGrowthStreak(history: number[]): number {
  if (history.length === 0 || !history.every((v) => v > 0)) return 0;
  let best = 0;
  let current = 0;
  for (let i = 1; i < history.length; i++) {
    if (history[i] > history[i - 1]) {
      current += 1;
      if (current > best) best = current;
    } else {
      current = 0;
    }
  }
  return best;
}

export function runDcf(f: Fundamentals, meta: ModelMeta, config: DcfConfig): ModelResult {
  if (isFinancialSector(f.sector)) {
    return { status: "n/a", modelId: meta.id, modelName: meta.name, category: meta.category,
      reason: "invalid_for_financials", detail: "DCF models are not applicable to financials" };
  }
  if (f.freeCashFlowTTM <= 0) {
    return { status: "n/a", modelId: meta.id, modelName: meta.name, category: meta.category,
      reason: "negative_fcf", detail: `FCF ${f.freeCashFlowTTM.toLocaleString()} <= 0` };
  }
  const discount = waccFor(f);
  if (discount <= f.longTermGrowthRate) {
    return { status: "n/a", modelId: meta.id, modelName: meta.name, category: meta.category,
      reason: "growth_exceeds_discount_rate",
      detail: `WACC ${discount.toFixed(4)} <= g ${f.longTermGrowthRate}` };
  }

  const g1 = Math.min(0.10, f.revenueGrowth5Y);
  let fcf = f.freeCashFlowTTM;
  let revenue = f.revenueTTM;
  let ebitda = f.ebitdaTTM;
  let pvExplicit = 0;

  const assumptions: ModelAssumption[] = [];
  const fcfHistory5Y = f.fcfHistory5Y;
  if (fcfHistory5Y.length > 0) {
    const fcf5YAvg =
      fcfHistory5Y.reduce((a, b) => a + b, 0) / fcfHistory5Y.length;
    if (fcf5YAvg > 0 && f.freeCashFlowTTM > 1.5 * fcf5YAvg) {
      if (fcfGrowthStreak(fcfHistory5Y) >= 3) {
        assumptions.push("fcf_growth_trend");
      } else {
        assumptions.push("fcf_above_5y_average");
      }
    }
  }

  for (let t = 1; t <= config.years; t++) {
    fcf *= 1 + g1; revenue *= 1 + g1; ebitda *= 1 + g1;
    pvExplicit += fcf / Math.pow(1 + discount, t);
  }

  const inputs: Record<string, number> = {
    years: config.years, fcfTTM: f.freeCashFlowTTM, wacc: discount, g1, pvExplicit,
  };
  let terminalValue: number;
  if (config.terminalMethod === "growth") {
    terminalValue = (fcf * (1 + f.longTermGrowthRate)) / (discount - f.longTermGrowthRate);
    inputs.g2 = f.longTermGrowthRate;
    inputs.fcfTerminal = fcf;
  } else if (config.terminalMethod === "revenue") {
    const peerEvRevenue = median(f.peers.map((p) => p.evToRevenue ?? NaN));
    if (peerEvRevenue === null) {
      return { status: "n/a", modelId: meta.id, modelName: meta.name, category: meta.category,
        reason: "missing_inputs", detail: "No peer EV/Revenue multiples available" };
    }
    terminalValue = revenue * peerEvRevenue;
    inputs.peerEvRevenue = peerEvRevenue;
    inputs.terminalRevenue = revenue;
  } else {
    const peerEvEbitda = median(f.peers.map((p) => p.evToEbitda ?? NaN));
    if (peerEvEbitda === null) {
      return { status: "n/a", modelId: meta.id, modelName: meta.name, category: meta.category,
        reason: "missing_inputs", detail: "No peer EV/EBITDA multiples available" };
    }
    terminalValue = ebitda * peerEvEbitda;
    inputs.peerEvEbitda = peerEvEbitda;
    inputs.terminalEbitda = ebitda;
  }

  const pvTerminal = terminalValue / Math.pow(1 + discount, config.years);
  const enterpriseValue = pvExplicit + pvTerminal;
  const equityValue = enterpriseValue - f.totalDebt + f.cashAndEquivalents;
  const fairValue = equityValue / f.sharesOutstanding;

  inputs.terminalValue = terminalValue;
  inputs.pvTerminal = pvTerminal;
  inputs.enterpriseValue = enterpriseValue;
  inputs.equityValue = equityValue;

  let detail: string | undefined;
  if (assumptions.includes("fcf_growth_trend")) {
    const streak = fcfGrowthStreak(f.fcfHistory5Y);
    detail = `FCF has grown ${streak} consecutive years — terminal growth may understate intrinsic value.`;
  } else if (assumptions.includes("fcf_above_5y_average")) {
    const fcf5YAvg =
      f.fcfHistory5Y.reduce((a, b) => a + b, 0) / f.fcfHistory5Y.length;
    const ratio = f.freeCashFlowTTM / fcf5YAvg;
    detail = `FCF TTM is ${ratio.toFixed(1)}x the 5Y average — terminal growth may overstate intrinsic value.`;
  }

  return { status: "ok", modelId: meta.id, modelName: meta.name, category: meta.category,
    fairValue, confidence: meta.baseConfidence, inputs, asOf: f.asOf,
    assumptions: assumptions.length > 0 ? assumptions : undefined,
    detail };
}
