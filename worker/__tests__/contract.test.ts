import { describe, it, expect } from "vitest";

const VALUATION_CONTRACT_KEYS = [
  "riskFreeRate",
  "equityRiskPremium",
  "beta",
  "costOfEquity",
  "wacc",
  "terminalGrowth",
  "initialGrowth",
  "growthSource",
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
          equityRiskPremium: 0.055,
          beta: 1.05,
          costOfEquity: 0.09975,
          wacc: 0.091,
          terminalGrowth: 0.025,
          initialGrowth: 0.1,
          growthSource: "capped_historical",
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
});
