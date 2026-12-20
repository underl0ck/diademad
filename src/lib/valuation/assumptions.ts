import { costOfDebt, costOfEquity, waccFor } from "./math";
import { isFinancialSector } from "./sectors";
import {
  BETA_CAP,
  BETA_FLOOR,
  BRL_RISK_FREE_RATE_AS_OF,
  BRL_RISK_FREE_RATE_SOURCE,
  EQUITY_RISK_PREMIUM_SOURCE,
  TERMINAL_GROWTH_AS_OF,
  TERMINAL_GROWTH_BASIS,
  TERMINAL_GROWTH_SOURCE,
  USD_RISK_FREE_RATE_AS_OF,
  USD_RISK_FREE_RATE_SOURCE,
  VALUATION_METHODOLOGY_VERSION,
  WARNING_COST_OF_DEBT_ABOVE_COST_OF_EQUITY,
  WARNING_COST_OF_EQUITY_BELOW_RISK_FREE,
  WARNING_RISK_FREE_RATE_STALE,
  isRiskFreeRateStale,
} from "./rates";
import type { BetaClampedTo, Fundamentals, ValuationAssumptions } from "./types";

export const DCF_INITIAL_GROWTH_CAP = 0.1;

function betaClampOf(betaRaw: number | null): BetaClampedTo {
  if (betaRaw == null) return null;
  if (betaRaw < BETA_FLOOR) return "floor";
  if (betaRaw > BETA_CAP) return "cap";
  return null;
}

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
  const re = costOfEquity(f);
  const financial = isFinancialSector(f.sector);
  const betaRaw =
    typeof f.betaRaw === "number" && Number.isFinite(f.betaRaw) ? f.betaRaw : null;
  const betaDefaulted = f.betaRaw === null || f.betaDefaulted === true;
  const currency = f.currency.trim().toUpperCase();
  const isBrl = currency === "BRL";
  const riskFreeRateAsOf =
    f.riskFreeRateAsOf ?? (isBrl ? BRL_RISK_FREE_RATE_AS_OF : USD_RISK_FREE_RATE_AS_OF);
  const riskFreeRateSource =
    f.riskFreeRateSource ?? (isBrl ? BRL_RISK_FREE_RATE_SOURCE : USD_RISK_FREE_RATE_SOURCE);

  return {
    riskFreeRate: f.riskFreeRate,
    riskFreeRateAsOf,
    riskFreeRateSource,
    equityRiskPremium: f.equityRiskPremium,
    equityRiskPremiumSource: EQUITY_RISK_PREMIUM_SOURCE,
    beta: f.beta,
    betaRaw,
    betaClampedTo: betaClampOf(betaRaw),
    betaDefaulted,
    costOfEquity: re,
    wacc: financial ? re : waccFor(f),
    waccBasis: financial ? "cost_of_equity_financial" : "blended",
    costOfDebtApplicable: !financial,
    costOfDebt: debt.value,
    costOfDebtRaw: debt.raw,
    costOfDebtClamped: debt.clamped,
    costOfDebtPreTax: debt.preTax,
    costOfDebtSpread: debt.spread,
    costOfDebtObservedPreTax: debt.observedPreTax,
    terminalGrowth: f.longTermGrowthRate,
    terminalGrowthBasis: f.terminalGrowthBasis ?? TERMINAL_GROWTH_BASIS,
    terminalGrowthSource: f.terminalGrowthSource ?? TERMINAL_GROWTH_SOURCE,
    terminalGrowthAsOf: f.terminalGrowthAsOf ?? TERMINAL_GROWTH_AS_OF,
    initialGrowth,
    growthSource,
    methodologyVersion: VALUATION_METHODOLOGY_VERSION,
  };
}

export function attachAssumptions(f: Fundamentals): Fundamentals {
  const assumptions = buildValuationAssumptions(f);
  const warnings = new Set(f.dataWarnings ?? []);
  if (assumptions.costOfEquity <= assumptions.riskFreeRate) {
    warnings.add(WARNING_COST_OF_EQUITY_BELOW_RISK_FREE);
  }
  if (assumptions.costOfDebtApplicable && assumptions.costOfDebt > assumptions.costOfEquity) {
    warnings.add(WARNING_COST_OF_DEBT_ABOVE_COST_OF_EQUITY);
  }
  if (isRiskFreeRateStale(assumptions.riskFreeRateAsOf, f.asOf)) {
    warnings.add(WARNING_RISK_FREE_RATE_STALE);
  }
  return {
    ...f,
    assumptions,
    dataWarnings: warnings.size > 0 ? [...warnings] : undefined,
  };
}
