import { describe, expect, it } from "vitest";
import { buildValuationAssumptions } from "../assumptions";
import { costOfEquity, waccFor } from "../math";
import { ITUB_MOCK, PBR_MOCK } from "../../mock/fundamentals";

describe("buildValuationAssumptions", () => {
  it("exposes the rates and reports when historical initial growth was capped", () => {
    const fundamentals = {
      ...PBR_MOCK,
      revenueGrowth5Y: 0.18,
      revenueGrowthSource: "historical" as const,
    };
    const assumptions = buildValuationAssumptions(fundamentals);

    expect(assumptions).toMatchObject({
      riskFreeRate: fundamentals.riskFreeRate,
      equityRiskPremium: fundamentals.equityRiskPremium,
      beta: fundamentals.beta,
      costOfEquity: costOfEquity(fundamentals),
      wacc: waccFor(fundamentals),
      terminalGrowth: fundamentals.longTermGrowthRate,
      initialGrowth: 0.1,
      growthSource: "capped_historical",
    });
  });

  it("identifies historical growth at the cap and fallback growth separately", () => {
    expect(buildValuationAssumptions({
      ...PBR_MOCK,
      revenueGrowth5Y: 0.1,
      revenueGrowthSource: "historical",
    }).growthSource).toBe("historical");

    expect(buildValuationAssumptions({
      ...ITUB_MOCK,
      revenueGrowth5Y: 0.06,
      revenueGrowthSource: "fallback",
    }).growthSource).toBe("fallback");
  });

  it("clamps BRL after-tax cost of debt into [3%, 15%] and discloses it", () => {
    const missingInterest = {
      ...PBR_MOCK,
      currency: "BRL",
      interestExpenseTTM: 0,
    };
    const missingAssumptions = buildValuationAssumptions(missingInterest);
    expect(missingAssumptions.costOfDebt).toBeCloseTo(0.03, 6);
    expect(missingAssumptions.costOfDebtRaw).toBe(0);
    expect(missingAssumptions.costOfDebtClamped).toBe(true);
    expect(missingAssumptions.wacc).toBeCloseTo(waccFor(missingInterest), 10);

    const highInterest = {
      ...PBR_MOCK,
      currency: "BRL",
      interestExpenseTTM: 50_000_000_000,
    };
    const highAssumptions = buildValuationAssumptions(highInterest);
    expect(highAssumptions.costOfDebt).toBeCloseTo(0.15, 6);
    expect(highAssumptions.costOfDebtRaw).toBeGreaterThan(0.15);
    expect(highAssumptions.costOfDebtClamped).toBe(true);

    const usdAssumptions = buildValuationAssumptions({
      ...PBR_MOCK,
      currency: "USD",
      interestExpenseTTM: 0,
    });
    expect(usdAssumptions.costOfDebt).toBe(0);
    expect(usdAssumptions.costOfDebtClamped).toBe(false);
  });
});
