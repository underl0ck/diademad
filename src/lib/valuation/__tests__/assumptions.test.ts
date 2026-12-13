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
});
