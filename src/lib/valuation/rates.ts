import type { Fundamentals } from "./types";

export const VALUATION_METHODOLOGY_VERSION = "2026-12-discount-v1";

export const USD_RISK_FREE_RATE = 0.042;
export const USD_RISK_FREE_RATE_AS_OF = "2026-12-09";
export const USD_RISK_FREE_RATE_SOURCE =
  "US 10Y Treasury yield (labelled constant, interim, manually maintained)";

export const BRL_RISK_FREE_RATE = 0.1375;
export const BRL_RISK_FREE_RATE_AS_OF = "2026-12-09";
export const BRL_RISK_FREE_RATE_SOURCE =
  "BCB Copom decision (interim, manually maintained)";

// Backwards-compatible names for existing imports/tests.
export const US_10Y_TREASURY_YIELD = USD_RISK_FREE_RATE;
export const BRAZIL_SELIC_RATE = BRL_RISK_FREE_RATE;

export const EQUITY_RISK_PREMIUM = 0.055;
export const EQUITY_RISK_PREMIUM_SOURCE = "unsourced, to be documented";

export const TERMINAL_GROWTH_RATE = 0.045;
export const TERMINAL_GROWTH_BASIS = "nominal" as const;
export const TERMINAL_GROWTH_SOURCE =
  "3.0% inflation target + 1.5% real growth (documented nominal constant)";
export const TERMINAL_GROWTH_AS_OF = "2026-12-09";

export const COST_OF_DEBT_SPREAD = 0.025;
export const COST_OF_DEBT_SPREAD_NOTE =
  "Flat 2.5% spread over risk-free rate; flagged for owner review.";
export const STATUTORY_MARGINAL_TAX_RATE = 0.34;

export const BETA_FLOOR = 0.8;
export const BETA_CAP = 2.0;
export const BETA_DEFAULT = 1.0;

export const RISK_FREE_RATE_STALE_DAYS = 60;

export const WARNING_CURRENCY_UNKNOWN_RISK_FREE_FALLBACK =
  "currency_unknown_risk_free_fallback";
export const WARNING_MACRO_RATE_FALLBACK_CONSTANT = "macro_rate_fallback_constant";
export const WARNING_RISK_FREE_RATE_STALE = "risk_free_rate_stale";
export const WARNING_COST_OF_EQUITY_BELOW_RISK_FREE =
  "cost_of_equity_below_risk_free";
export const WARNING_COST_OF_DEBT_ABOVE_COST_OF_EQUITY =
  "cost_of_debt_above_cost_of_equity";

export type MacroRate = {
  currency: string;
  riskFreeRate: number;
  asOf: string;
  source: string;
};

export type MacroRateMap = Record<string, MacroRate>;

export type ResolvedRiskFreeRate = {
  currency: string;
  rate: number;
  asOf: string;
  source: string;
  usedFallback: boolean;
};

const BRL_DEFAULT_RATE: MacroRate = {
  currency: "BRL",
  riskFreeRate: BRL_RISK_FREE_RATE,
  asOf: BRL_RISK_FREE_RATE_AS_OF,
  source: BRL_RISK_FREE_RATE_SOURCE,
};

const USD_DEFAULT_RATE: MacroRate = {
  currency: "USD",
  riskFreeRate: USD_RISK_FREE_RATE,
  asOf: USD_RISK_FREE_RATE_AS_OF,
  source: USD_RISK_FREE_RATE_SOURCE,
};

export function resolveRiskFreeRate(
  currency: string,
  macroRates: MacroRateMap = {},
): ResolvedRiskFreeRate {
  const code = (currency ?? "").trim().toUpperCase();
  if (code === "BRL") {
    const row = macroRates.BRL ?? BRL_DEFAULT_RATE;
    return {
      currency: "BRL",
      rate: row.riskFreeRate,
      asOf: row.asOf,
      source: row.source,
      usedFallback: false,
    };
  }
  if (code === "USD") {
    const row = macroRates.USD ?? USD_DEFAULT_RATE;
    return {
      currency: "USD",
      rate: row.riskFreeRate,
      asOf: row.asOf,
      source: row.source,
      usedFallback: false,
    };
  }
  return {
    currency: "USD",
    rate: USD_DEFAULT_RATE.riskFreeRate,
    asOf: USD_DEFAULT_RATE.asOf,
    source: USD_DEFAULT_RATE.source,
    usedFallback: true,
  };
}

export function riskFreeRateForCurrency(currency: string): number {
  return resolveRiskFreeRate(currency).rate;
}

export function isRiskFreeRateStale(
  asOfDate: string,
  valuationDate: string,
  staleDays = RISK_FREE_RATE_STALE_DAYS,
): boolean {
  const asOfMs = Date.parse(asOfDate);
  const valuationMs = Date.parse(valuationDate);
  if (!Number.isFinite(asOfMs) || !Number.isFinite(valuationMs)) return false;
  return valuationMs - asOfMs > staleDays * 24 * 60 * 60 * 1000;
}

export function applyMacroAssumptions(
  f: Fundamentals,
  macroRates: MacroRateMap = {},
  options: { unknownCurrencyFallback?: boolean } = {},
): Fundamentals {
  const code = (f.currency ?? "").trim().toUpperCase();
  const resolved = options.unknownCurrencyFallback
    ? {
        currency: "USD",
        rate: USD_DEFAULT_RATE.riskFreeRate,
        asOf: USD_DEFAULT_RATE.asOf,
        source: USD_DEFAULT_RATE.source,
        usedFallback: true,
      }
    : resolveRiskFreeRate(f.currency, macroRates);
  const macroRateAvailable =
    (code === "BRL" || code === "USD") && macroRates[code] != null;
  const warnings = new Set(f.dataWarnings ?? []);
  if (resolved.usedFallback) {
    warnings.add(WARNING_CURRENCY_UNKNOWN_RISK_FREE_FALLBACK);
  }
  if (options.unknownCurrencyFallback === true || !macroRateAvailable) {
    warnings.add(WARNING_MACRO_RATE_FALLBACK_CONSTANT);
  }
  if (isRiskFreeRateStale(resolved.asOf, f.asOf)) {
    warnings.add(WARNING_RISK_FREE_RATE_STALE);
  }
  return {
    ...f,
    riskFreeRate: resolved.rate,
    equityRiskPremium: EQUITY_RISK_PREMIUM,
    longTermGrowthRate: TERMINAL_GROWTH_RATE,
    riskFreeRateAsOf: resolved.asOf,
    riskFreeRateSource: resolved.source,
    terminalGrowthBasis: TERMINAL_GROWTH_BASIS,
    terminalGrowthSource: TERMINAL_GROWTH_SOURCE,
    terminalGrowthAsOf: TERMINAL_GROWTH_AS_OF,
    dataWarnings: warnings.size > 0 ? [...warnings] : undefined,
  };
}
