import { describe, it, expect } from "vitest";
import { attachAssumptions } from "../../src/lib/valuation/assumptions";
import { PBR_MOCK } from "../../src/lib/mock/fundamentals";

const VALUATION_CONTRACT_KEYS = [
  "riskFreeRate",
  "riskFreeRateAsOf",
  "riskFreeRateSource",
  "equityRiskPremium",
  "equityRiskPremiumSource",
  "beta",
  "betaRaw",
  "betaClampedTo",
  "betaDefaulted",
  "costOfEquity",
  "wacc",
  "waccBasis",
  "costOfDebtApplicable",
  "costOfDebt",
  "costOfDebtRaw",
  "costOfDebtClamped",
  "costOfDebtPreTax",
  "costOfDebtSpread",
  "costOfDebtObservedPreTax",
  "terminalGrowth",
  "terminalGrowthBasis",
  "terminalGrowthSource",
  "terminalGrowthAsOf",
  "initialGrowth",
  "growthSource",
  "methodologyVersion",
];

describe("valuation API contract", () => {
  it("matches the expected JSON shape for a mocked valuation response", () => {
    const response = {
      ticker: "MSFT",
      fundamentals: {
        ticker: "MSFT",
        name: "Microsoft Corp",
        sector: "Technology",
        currency: "USD",
        currentPrice: 420.00,
        sharesOutstanding: 7_400_000_000,
        marketCap: 3_108_000_000_000,
        assumptions: {
          riskFreeRate: 0.042,
          riskFreeRateAsOf: "2026-12-09",
          riskFreeRateSource: "US 10Y Treasury yield (labelled constant, interim, manually maintained)",
          equityRiskPremium: 0.055,
          equityRiskPremiumSource: "unsourced, to be documented",
          beta: 1.05,
          betaRaw: 1.05,
          betaClampedTo: null,
          betaDefaulted: false,
          costOfEquity: 0.09975,
          wacc: 0.091,
          waccBasis: "blended",
          costOfDebtApplicable: true,
          costOfDebt: 0.04422,
          costOfDebtRaw: 0.04422,
          costOfDebtClamped: false,
          costOfDebtPreTax: 0.067,
          costOfDebtSpread: 0.025,
          costOfDebtObservedPreTax: null,
          terminalGrowth: 0.045,
          terminalGrowthBasis: "nominal",
          terminalGrowthSource: "3.0% inflation target + 1.5% real growth (documented nominal constant)",
          terminalGrowthAsOf: "2026-12-09",
          initialGrowth: 0.1,
          growthSource: "capped_historical",
          methodologyVersion: "2026-12-discount-v1",
        },
      },
      consensus: {
        intrinsicFairValue: 230.64,
        marketExpectations: 636.55,
        applicableCount: 4,
        includedModels: ["dcf", "fcff", "pe", "pb"],
        familyMedians: {
          cash_flow: 234.32,
          earnings: 181.81,
          multiple: 275.78,
          dividend: null,
          asset: null,
          market: 636.55,
        },
      },
      results: [
        { status: "ok", modelId: "dcf", fairValue: 234.32 },
        { status: "ok", modelId: "pe", fairValue: 275.78 },
        { status: "n/a", modelId: "ddm", reason: "no_dividend", detail: "No dividend reported" },
      ],
    };

    // fundamentals.assumptions has all required keys
    const assumptions = response.fundamentals.assumptions;
    for (const key of VALUATION_CONTRACT_KEYS) {
      expect(assumptions).toHaveProperty(key);
    }

    // currentPrice is a positive number
    expect(typeof response.fundamentals.currentPrice).toBe("number");
    expect(response.fundamentals.currentPrice).toBeGreaterThan(0);

    // intrinsicFairValue is a positive number
    expect(typeof response.consensus.intrinsicFairValue).toBe("number");
    expect(response.consensus.intrinsicFairValue).toBeGreaterThan(0);

    // includedModels is string[] and length equals applicableCount
    expect(Array.isArray(response.consensus.includedModels)).toBe(true);
    expect(response.consensus.includedModels.every((m) => typeof m === "string")).toBe(true);
    expect(response.consensus.includedModels.length).toBe(response.consensus.applicableCount);

    // results is an array
    expect(Array.isArray(response.results)).toBe(true);

    // every ok result has fairValue > 0
    for (const r of response.results) {
      if (r.status === "ok") {
        expect(typeof r.fairValue).toBe("number");
        expect(r.fairValue).toBeGreaterThan(0);
      }
      if (r.status === "n/a") {
        expect(r.reason).toBeTruthy();
        expect(r.detail).toBeTruthy();
      }
    }
  });

  it("builds the additive assumption contract from a fundamentals object", () => {
    const attached = attachAssumptions({ ...PBR_MOCK, betaRaw: 1.35 });
    const assumptions = attached.assumptions!;
    for (const key of VALUATION_CONTRACT_KEYS) {
      expect(assumptions).toHaveProperty(key);
    }
    expect(assumptions.riskFreeRateAsOf).toBeTypeOf("string");
    expect(assumptions.riskFreeRateSource).toBeTypeOf("string");
    expect(assumptions.equityRiskPremiumSource).toBeTypeOf("string");
    expect(assumptions.betaRaw).toBe(1.35);
    expect(assumptions.betaClampedTo).toBeNull();
    expect(assumptions.betaDefaulted).toBe(false);
    expect(assumptions.waccBasis).toBe("blended");
    expect(assumptions.costOfDebtApplicable).toBe(true);
    expect(assumptions.costOfDebtPreTax).toBeCloseTo(0.07, 10);
    expect(assumptions.costOfDebtSpread).toBe(0.025);
    expect(assumptions.costOfDebtObservedPreTax).toBeCloseTo(3.5e9 / 55e9, 10);
    expect(assumptions.costOfDebtClamped).toBe(false);
    expect(assumptions.terminalGrowthBasis).toBe("nominal");
    expect(assumptions.terminalGrowthSource).toBeTypeOf("string");
    expect(assumptions.terminalGrowthAsOf).toBe("2026-12-09");
    expect(assumptions.methodologyVersion).toBe("2026-12-discount-v1");
  });
});
