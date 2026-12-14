import { describe, it, expect } from "vitest";
import { peModel } from "../pe";
import type { Fundamentals } from "../../types";

const baseFundamentals: Fundamentals = {
  ticker: "PETR4",
  name: "Petroleo Brasileiro SA",
  sector: "Energy",
  currency: "BRL",
  fiscalYearEnd: "2024-12-31",
  currentPrice: 35.0,
  sharesOutstanding: 7_447_000_000,
  marketCap: 260_645_000_000,
  revenueTTM: 0,
  operatingIncomeTTM: 0,
  ebitdaTTM: 0,
  netIncomeTTM: 0,
  epsTTM: 9.82,
  epsForward: null,
  totalDebt: 0,
  cashAndEquivalents: 0,
  totalEquity: 0,
  investedCapital: 0,
  interestExpenseTTM: 0,
  effectiveTaxRate: 0,
  freeCashFlowTTM: 0,
  operatingCashFlowTTM: 0,
  capitalExpendituresTTM: 0,
  depreciationAmortizationTTM: 0,
  changeInWorkingCapitalTTM: 0,
  fcfHistory5Y: [],
  dividendPerShare: 0,
  dividendGrowthRate5Y: 0,
  payoutRatio: 0,
  revenueGrowth5Y: 0,
  epsGrowth5Y: 0,
  beta: 1.0,
  riskFreeRate: 0.12,
  equityRiskPremium: 0.05,
  longTermGrowthRate: 0.02,
  analystTargetPrice: null,
  analystTargetLow: null,
  analystTargetHigh: null,
  peers: [
    { ticker: "XOM", sector: "Energy", peRatio: 15.12, evToEbitda: null, pbRatio: null, priceToSales: null },
    { ticker: "CVX", sector: "Energy", peRatio: 14.50, evToEbitda: null, pbRatio: null, priceToSales: null },
    { ticker: "SHEL", sector: "Energy", peRatio: 11.80, evToEbitda: null, pbRatio: null, priceToSales: null },
    { ticker: "BP", sector: "Energy", peRatio: 9.20, evToEbitda: null, pbRatio: null, priceToSales: null },
  ],
  peerSource: "yahoo_fallback",
  assumptions: undefined,
  source: "yahoo",
  asOf: "2024-12-31",
};

describe("PE model epsForward sanity guard", () => {
  it("rejects implausible forward EPS (>2.5x TTM) and falls back to TTM", () => {
    const f = { ...baseFundamentals, epsForward: 29.53 } as Fundamentals;
    const result = peModel(f);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.fairValue).toBeCloseTo(9.82 * 13.15, 2);
      expect(result.inputs.eps).toBe(9.82);
      expect(result.assumptions).toContain("eps_forward_rejected");
    }
  });

  it("uses forward EPS when plausible (<=2.5x TTM)", () => {
    const f = { ...baseFundamentals, epsForward: 12 } as Fundamentals;
    const result = peModel(f);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.fairValue).toBeCloseTo(12 * 13.15, 2);
      expect(result.inputs.eps).toBe(12);
      expect(result.assumptions).toEqual([]);
    }
  });

  it("falls back to TTM when forward EPS is null", () => {
    const f = { ...baseFundamentals, epsForward: null } as Fundamentals;
    const result = peModel(f);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.fairValue).toBeCloseTo(9.82 * 13.15, 2);
      expect(result.inputs.eps).toBe(9.82);
      expect(result.assumptions).toEqual([]);
    }
  });

  it("falls back to TTM when forward EPS is negative", () => {
    const f = { ...baseFundamentals, epsForward: -3 } as Fundamentals;
    const result = peModel(f);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.fairValue).toBeCloseTo(9.82 * 13.15, 2);
      expect(result.inputs.eps).toBe(9.82);
      expect(result.assumptions).toEqual([]);
    }
  });
});
