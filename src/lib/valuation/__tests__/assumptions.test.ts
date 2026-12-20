import { describe, expect, it } from "vitest";
import { attachAssumptions, buildValuationAssumptions } from "../assumptions";
import { costOfDebt, costOfEquity, waccFor } from "../math";
import {
  COST_OF_DEBT_SPREAD,
  EQUITY_RISK_PREMIUM_SOURCE,
  STATUTORY_MARGINAL_TAX_RATE,
  TERMINAL_GROWTH_BASIS,
  VALUATION_METHODOLOGY_VERSION,
  WARNING_COST_OF_DEBT_ABOVE_COST_OF_EQUITY,
  WARNING_COST_OF_EQUITY_BELOW_RISK_FREE,
} from "../rates";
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
      waccBasis: "blended",
      costOfDebtApplicable: true,
      terminalGrowth: fundamentals.longTermGrowthRate,
      initialGrowth: 0.1,
      growthSource: "capped_historical",
      equityRiskPremiumSource: EQUITY_RISK_PREMIUM_SOURCE,
      methodologyVersion: VALUATION_METHODOLOGY_VERSION,
      terminalGrowthBasis: TERMINAL_GROWTH_BASIS,
    });
  });

  it("uses cost of equity and marks cost of debt not applicable for financials", () => {
    for (const sector of ["Banks", "Holding Companies", "Financials"]) {
      const assumptions = buildValuationAssumptions({ ...ITUB_MOCK, sector });
      expect(assumptions.wacc).toBeCloseTo(assumptions.costOfEquity, 10);
      expect(assumptions.waccBasis).toBe("cost_of_equity_financial");
      expect(assumptions.costOfDebtApplicable).toBe(false);
    }

    const pbr = buildValuationAssumptions(PBR_MOCK);
    expect(pbr.waccBasis).toBe("blended");
    expect(pbr.costOfDebtApplicable).toBe(true);
    expect(pbr.wacc).toBeCloseTo(waccFor(PBR_MOCK), 10);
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

  it("prices cost of debt from risk-free plus spread with a single statutory tax shield and no clamp", () => {
    const missingInterest = {
      ...PBR_MOCK,
      currency: "BRL",
      riskFreeRate: 0.1375,
      interestExpenseTTM: 0,
    };
    const missingAssumptions = buildValuationAssumptions(missingInterest);
    expect(missingAssumptions.costOfDebtPreTax).toBeCloseTo(0.1375 + COST_OF_DEBT_SPREAD, 10);
    expect(missingAssumptions.costOfDebtSpread).toBe(COST_OF_DEBT_SPREAD);
    expect(missingAssumptions.costOfDebt).toBeCloseTo((0.1375 + 0.025) * (1 - 0.34), 10);
    expect(missingAssumptions.costOfDebtRaw).toBeCloseTo(missingAssumptions.costOfDebt, 10);
    expect(missingAssumptions.costOfDebtClamped).toBe(false);
    expect(missingAssumptions.costOfDebtObservedPreTax).toBeNull();
    expect(missingAssumptions.wacc).toBeCloseTo(waccFor(missingInterest), 10);

    const highInterest = {
      ...PBR_MOCK,
      currency: "BRL",
      riskFreeRate: 0.1375,
      interestExpenseTTM: 50_000_000_000,
    };
    const highAssumptions = buildValuationAssumptions(highInterest);
    expect(highAssumptions.costOfDebt).toBeCloseTo((0.1375 + 0.025) * (1 - 0.34), 10);
    expect(highAssumptions.costOfDebtClamped).toBe(false);
    expect(highAssumptions.costOfDebtObservedPreTax).toBeCloseTo(50_000_000_000 / 55_000_000_000, 10);

    const usdAssumptions = buildValuationAssumptions({
      ...PBR_MOCK,
      currency: "USD",
      riskFreeRate: 0.042,
      interestExpenseTTM: 0,
    });
    expect(usdAssumptions.costOfDebt).toBeCloseTo(
      (0.042 + COST_OF_DEBT_SPREAD) * (1 - STATUTORY_MARGINAL_TAX_RATE),
      10,
    );
    expect(usdAssumptions.costOfDebtClamped).toBe(false);
    expect(usdAssumptions.costOfDebtObservedPreTax).toBeNull();
  });

  it("exposes raw beta, clamp metadata, default disclosure, and rate metadata", () => {
    const floored = buildValuationAssumptions({ ...PBR_MOCK, betaRaw: 0.4, beta: 0.8 });
    expect(floored.betaRaw).toBe(0.4);
    expect(floored.betaClampedTo).toBe("floor");
    expect(floored.betaDefaulted).toBe(false);

    const capped = buildValuationAssumptions({ ...PBR_MOCK, betaRaw: 2.5, beta: 2 });
    expect(capped.betaClampedTo).toBe("cap");

    const missing = buildValuationAssumptions({
      ...PBR_MOCK,
      betaRaw: null,
      beta: 1,
      betaDefaulted: true,
      riskFreeRateAsOf: "2026-12-09",
      riskFreeRateSource: "test source",
      terminalGrowthBasis: "nominal",
      terminalGrowthSource: "test growth source",
      terminalGrowthAsOf: "2026-12-09",
    });
    expect(missing.betaRaw).toBeNull();
    expect(missing.betaClampedTo).toBeNull();
    expect(missing.betaDefaulted).toBe(true);
    expect(missing.riskFreeRateAsOf).toBe("2026-12-09");
    expect(missing.riskFreeRateSource).toBe("test source");
    expect(missing.terminalGrowthSource).toBe("test growth source");
    expect(missing.terminalGrowthAsOf).toBe("2026-12-09");
  });

  it("does not clamp policy cost of debt and computes observed cost of debt without fabricating rates", () => {
    const policy = costOfDebt({ riskFreeRate: 0.1375, interestExpenseTTM: 0, totalDebt: 100 });
    expect(policy.value).toBeCloseTo(0.10725, 10);
    expect(policy.preTax).toBeCloseTo(0.1625, 10);
    expect(policy.raw).toBeCloseTo(0.10725, 10);
    expect(policy.clamped).toBe(false);
    expect(policy.observedPreTax).toBeNull();

    const withObserved = costOfDebt({
      riskFreeRate: 0.042,
      interestExpenseTTM: 5,
      totalDebt: 100,
    });
    expect(withObserved.observedPreTax).toBeCloseTo(0.05, 10);
    expect(withObserved.value).toBeCloseTo(0.04422, 10);
  });
});

describe("attachAssumptions warnings", () => {
  it("warns when cost of equity is at or below risk-free", () => {
    const attached = attachAssumptions({
      ...PBR_MOCK,
      riskFreeRate: 0.04,
      beta: 0,
      asOf: "2026-12-19T00:00:00.000Z",
    });
    expect(attached.dataWarnings).toContain(WARNING_COST_OF_EQUITY_BELOW_RISK_FREE);
  });

  it("warns when after-tax cost of debt exceeds cost of equity for non-financials", () => {
    const attached = attachAssumptions({
      ...PBR_MOCK,
      riskFreeRate: 0.04,
      beta: 0.02,
      asOf: "2026-12-19T00:00:00.000Z",
    });
    expect(attached.assumptions!.costOfDebt).toBeGreaterThan(attached.assumptions!.costOfEquity);
    expect(attached.dataWarnings).toContain(WARNING_COST_OF_DEBT_ABOVE_COST_OF_EQUITY);
    expect(attached.dataWarnings).not.toContain(WARNING_COST_OF_EQUITY_BELOW_RISK_FREE);
  });

  it("does not emit the cost-of-debt warning for financials and uses cost of equity", () => {
    const attached = attachAssumptions({
      ...PBR_MOCK,
      sector: "Banks",
      riskFreeRate: 0.04,
      beta: 0.02,
      asOf: "2026-12-19T00:00:00.000Z",
    });
    expect(attached.assumptions!.wacc).toBeCloseTo(attached.assumptions!.costOfEquity, 10);
    expect(attached.dataWarnings ?? []).not.toContain(WARNING_COST_OF_DEBT_ABOVE_COST_OF_EQUITY);
  });
});
