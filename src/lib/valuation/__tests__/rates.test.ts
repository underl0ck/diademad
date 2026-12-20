import { describe, it, expect } from "vitest";
import {
  BRL_RISK_FREE_RATE,
  BRL_RISK_FREE_RATE_AS_OF,
  BRL_RISK_FREE_RATE_SOURCE,
  EQUITY_RISK_PREMIUM,
  RISK_FREE_RATE_STALE_DAYS,
  TERMINAL_GROWTH_RATE,
  USD_RISK_FREE_RATE,
  VALUATION_METHODOLOGY_VERSION,
  WARNING_CURRENCY_UNKNOWN_RISK_FREE_FALLBACK,
  WARNING_MACRO_RATE_FALLBACK_CONSTANT,
  WARNING_RISK_FREE_RATE_STALE,
  applyMacroAssumptions,
  isRiskFreeRateStale,
  resolveRiskFreeRate,
  riskFreeRateForCurrency,
} from "../rates";
import { PBR_MOCK } from "../../mock/fundamentals";

describe("risk free rate selection", () => {
  it("returns US 10Y treasury yield for USD", () => {
    expect(riskFreeRateForCurrency("USD")).toBe(0.042);
  });

  it("returns Brazil SELIC rate for BRL", () => {
    expect(riskFreeRateForCurrency("BRL")).toBe(0.1375);
  });

  it("falls back to US yield for unknown currency", () => {
    expect(riskFreeRateForCurrency("EUR")).toBe(0.042);
    expect(riskFreeRateForCurrency("JPY")).toBe(0.042);
    expect(riskFreeRateForCurrency("")).toBe(0.042);
  });
});

describe("macro rate resolution and metadata", () => {
  it("uses the labelled BRL Selic constant by default", () => {
    expect(BRL_RISK_FREE_RATE).toBe(0.1375);
    expect(BRL_RISK_FREE_RATE_AS_OF).toBe("2026-12-09");
    expect(BRL_RISK_FREE_RATE_SOURCE).toMatch(/BCB Copom/);
    expect(VALUATION_METHODOLOGY_VERSION).toBe("2026-12-discount-v1");
  });

  it("uses macro_rates rows when supplied for BRL and USD", () => {
    const resolved = resolveRiskFreeRate("BRL", {
      BRL: {
        currency: "BRL",
        riskFreeRate: 0.125,
        asOf: "2026-12-01",
        source: "test row",
      },
    });
    expect(resolved).toEqual({
      currency: "BRL",
      rate: 0.125,
      asOf: "2026-12-01",
      source: "test row",
      usedFallback: false,
    });
    const usd = resolveRiskFreeRate("USD", {
      USD: {
        currency: "USD",
        riskFreeRate: 0.04,
        asOf: "2026-12-02",
        source: "test usd row",
      },
    });
    expect(usd.rate).toBe(0.04);
    expect(usd.usedFallback).toBe(false);
  });

  it("marks unknown and empty currencies as USD fallbacks", () => {
    for (const currency of ["", "EUR", "JPY"]) {
      const resolved = resolveRiskFreeRate(currency);
      expect(resolved.currency).toBe("USD");
      expect(resolved.rate).toBe(USD_RISK_FREE_RATE);
      expect(resolved.usedFallback).toBe(true);
    }
  });

  it("detects stale risk-free rates only after the 60-day threshold", () => {
    expect(RISK_FREE_RATE_STALE_DAYS).toBe(60);
    expect(isRiskFreeRateStale("2026-12-09", "2026-12-09")).toBe(false);
    expect(isRiskFreeRateStale("2026-12-09", "2027-02-07")).toBe(false);
    expect(isRiskFreeRateStale("2026-12-09", "2027-02-08")).toBe(true);
    expect(isRiskFreeRateStale("not-a-date", "2026-12-09")).toBe(false);
    expect(isRiskFreeRateStale("2026-12-09", "not-a-date")).toBe(false);
  });

  it("injects shared macro assumptions and metadata from a macro_rates row without fallback warning", () => {
    const injected = applyMacroAssumptions(
      {
        ...PBR_MOCK,
        currency: "BRL",
        asOf: "2026-12-19T00:00:00.000Z",
      },
      {
        BRL: {
          currency: "BRL",
          riskFreeRate: BRL_RISK_FREE_RATE,
          asOf: BRL_RISK_FREE_RATE_AS_OF,
          source: BRL_RISK_FREE_RATE_SOURCE,
        },
      },
    );
    expect(injected.riskFreeRate).toBe(BRL_RISK_FREE_RATE);
    expect(injected.equityRiskPremium).toBe(EQUITY_RISK_PREMIUM);
    expect(injected.longTermGrowthRate).toBe(TERMINAL_GROWTH_RATE);
    expect(injected.riskFreeRateAsOf).toBe(BRL_RISK_FREE_RATE_AS_OF);
    expect(injected.riskFreeRateSource).toBe(BRL_RISK_FREE_RATE_SOURCE);
    expect(injected.terminalGrowthBasis).toBe("nominal");
    expect(injected.terminalGrowthSource).toMatch(/inflation target/);
    expect(injected.dataWarnings).toBeUndefined();
  });

  it("emits macro_rate_fallback_constant when macro_rates has no row for the requested currency", () => {
    const empty = applyMacroAssumptions({
      ...PBR_MOCK,
      currency: "BRL",
      asOf: "2026-12-19T00:00:00.000Z",
    });
    expect(empty.riskFreeRate).toBe(BRL_RISK_FREE_RATE);
    expect(empty.dataWarnings).toContain(WARNING_MACRO_RATE_FALLBACK_CONSTANT);

    const missingCurrency = applyMacroAssumptions(
      {
        ...PBR_MOCK,
        currency: "BRL",
        asOf: "2026-12-19T00:00:00.000Z",
      },
      {
        USD: {
          currency: "USD",
          riskFreeRate: USD_RISK_FREE_RATE,
          asOf: "2026-12-09",
          source: "test usd row",
        },
      },
    );
    expect(missingCurrency.dataWarnings).toContain(WARNING_MACRO_RATE_FALLBACK_CONSTANT);
  });

  it("emits the unknown-currency fallback warning explicitly", () => {
    const injected = applyMacroAssumptions({
      ...PBR_MOCK,
      currency: "EUR",
      asOf: "2026-12-19T00:00:00.000Z",
      dataWarnings: ["existing_warning"],
    });
    expect(injected.riskFreeRate).toBe(USD_RISK_FREE_RATE);
    expect(injected.dataWarnings).toEqual(
      expect.arrayContaining([
        "existing_warning",
        WARNING_CURRENCY_UNKNOWN_RISK_FREE_FALLBACK,
        WARNING_MACRO_RATE_FALLBACK_CONSTANT,
      ]),
    );
  });

  it("emits the stale warning based on valuation asOf date", () => {
    const injected = applyMacroAssumptions({
      ...PBR_MOCK,
      currency: "BRL",
      asOf: "2027-03-01T00:00:00.000Z",
    });
    expect(injected.dataWarnings).toContain(WARNING_RISK_FREE_RATE_STALE);
  });
});
