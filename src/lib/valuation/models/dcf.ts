import type { DcfSensitivity, Fundamentals, ModelAssumption, ModelResult } from "../types";
import { MODELS } from "../registry";
import { isFinancialSector } from "../sectors";
import { buildValuationAssumptions } from "../assumptions";
import { fcfGrowthStreak } from "./dcf-shared";

function calculateDcf(
  f: Fundamentals,
  discount: number,
  terminalGrowth: number,
  initialGrowth: number,
) {
  const g1 = initialGrowth;
  let pvExplicit = 0;
  let fcf = f.freeCashFlowTTM;
  for (let t = 1; t <= 5; t++) {
    fcf *= 1 + g1;
    pvExplicit += fcf / Math.pow(1 + discount, t);
  }
  const terminalFcf = (fcf * (1 + terminalGrowth)) / (discount - terminalGrowth);
  const pvTerminal = terminalFcf / Math.pow(1 + discount, 5);
  const equityValue = pvExplicit + pvTerminal - f.totalDebt + f.cashAndEquivalents;
  return {
    fairValue: equityValue / f.sharesOutstanding,
    pvExplicit,
    pvTerminal,
    equityValue,
    g1,
  };
}

function calculateSensitivity(
  f: Fundamentals,
  discount: number,
  terminalGrowth: number,
  initialGrowth: number,
): DcfSensitivity {
  const waccs: DcfSensitivity["wacc"] = [discount - 0.01, discount, discount + 0.01];
  const growths: DcfSensitivity["growth"] = [
    terminalGrowth - 0.005,
    terminalGrowth,
    terminalGrowth + 0.005,
  ];
  const valueAt = (waccValue: number, growthValue: number): number | null =>
    waccValue <= growthValue     ? null
    : calculateDcf(f, waccValue, growthValue, initialGrowth).fairValue;

  const grid: DcfSensitivity["grid"] = [
    [
      valueAt(waccs[0], growths[0]),
      valueAt(waccs[0], growths[1]),
      valueAt(waccs[0], growths[2]),
    ],
    [
      valueAt(waccs[1], growths[0]),
      valueAt(waccs[1], growths[1]),
      valueAt(waccs[1], growths[2]),
    ],
    [
      valueAt(waccs[2], growths[0]),
      valueAt(waccs[2], growths[1]),
      valueAt(waccs[2], growths[2]),
    ],
  ];

  return { wacc: waccs, growth: growths, grid };
}

export function dcfModel(f: Fundamentals): ModelResult {
  const meta = MODELS.dcf;
  if (isFinancialSector(f.sector)) {
    return { status: "n/a", modelId: "dcf", modelName: meta.name, category: meta.category,
      reason: "invalid_for_financials", detail: "DCF is not applicable to financials" };
  }
  if (f.freeCashFlowTTM <= 0) {
    return { status: "n/a", modelId: "dcf", modelName: meta.name, category: meta.category,
      reason: "negative_fcf", detail: `FCF ${f.freeCashFlowTTM.toLocaleString()} <= 0` };
  }
  const valuationAssumptions = buildValuationAssumptions(f);
  const discount = valuationAssumptions.wacc;
  if (discount <= f.longTermGrowthRate) {
    return { status: "n/a", modelId: "dcf", modelName: meta.name, category: meta.category,
      reason: "growth_exceeds_discount_rate",
      detail: `WACC ${discount.toFixed(3)} <= terminal g ${f.longTermGrowthRate}` };
  }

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

  const valuation = calculateDcf(
    f,
    discount,
    valuationAssumptions.terminalGrowth,
    valuationAssumptions.initialGrowth,
  );
  const sensitivity = calculateSensitivity(
    f,
    discount,
    valuationAssumptions.terminalGrowth,
    valuationAssumptions.initialGrowth,
  );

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

  return { status: "ok", modelId: "dcf", modelName: meta.name, category: meta.category,
    fairValue: valuation.fairValue, confidence: meta.baseConfidence, sensitivity,
    inputs: {
      fcfTTM: f.freeCashFlowTTM, wacc: discount, g1: valuation.g1, g2: f.longTermGrowthRate,
      pvExplicit: valuation.pvExplicit, pvTerminal: valuation.pvTerminal, equityValue: valuation.equityValue,
    }, asOf: f.asOf,
    assumptions: assumptions.length > 0 ? assumptions : undefined,
    detail };
}
