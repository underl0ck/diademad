import { costOfDebt, costOfEquity, waccFor } from "./math";
import type { Fundamentals, ValuationAssumptions } from "./types";

export const DCF_INITIAL_GROWTH_CAP = 0.1;

export function buildValuationAssumptions(f: Fundamentals): ValuationAssumptions {
  const hasHistoricalGrowth = Number.isFinite(f.revenueGrowth5Y);
  const growthInput = hasHistoricalGrowth ? f.revenueGrowth5Y : f.longTermGrowthRate;
  const initialGrowth = Math.min(DCF_INITIAL_GROWTH_CAP, growthInput);
  const growthSource = growthInput > DCF_INITIAL_GROWTH_CAP
    ? "capped_historical"
    : !hasHistoricalGrowth || f.revenueGrowthSource === "fallback"
      ? "fallback"
      : "historical";
  const debt = costOfDebt(f);

  return {
    riskFreeRate: f.riskFreeRate,
    equityRiskPremium: f.equityRiskPremium,
    beta: f.beta,
    costOfEquity: costOfEquity(f),
    wacc: waccFor(f),
    costOfDebt: debt.value,
    costOfDebtRaw: debt.raw,
    costOfDebtClamped: debt.clamped,
    terminalGrowth: f.longTermGrowthRate,
    initialGrowth,
    growthSource,
  };
}
