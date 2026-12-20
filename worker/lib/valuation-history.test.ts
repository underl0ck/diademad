import { describe, expect, it } from "vitest";
import type { D1Like, D1LikeStatement } from "./db";
import { getValuationHistory, recordValuationHistory } from "./valuation-history";
import { buildValuationAssumptions } from "../../src/lib/valuation/assumptions";
import { ITUB_MOCK, PBR_MOCK } from "../../src/lib/mock/fundamentals";

type StatementLog = { sql: string; params: unknown[] };

class FakeD1 implements D1Like {
  logs: StatementLog[] = [];
  rows: Array<Record<string, unknown>> = [];

  prepare(sql: string): D1LikeStatement {
    const db = this;
    const params: unknown[] = [];
    const stmt: D1LikeStatement = {
      bind(...values: unknown[]) {
        params.splice(0, params.length, ...values);
        return stmt;
      },
      async first<T>() {
        return (db.rows[0] ?? null) as T | null;
      },
      async all<T>() {
        return { results: db.rows as T[] };
      },
      async run() {
        db.logs.push({ sql, params: [...params] });
        return {};
      },
    };
    return stmt;
  }
}

describe("valuation history persistence", () => {
  it("records methodology and discount-rate assumptions in the INSERT and ON CONFLICT update", async () => {
    const db = new FakeD1();
    const assumptions = buildValuationAssumptions({
      ...PBR_MOCK,
      betaRaw: 1.35,
      riskFreeRate: 0.1375,
      riskFreeRateAsOf: "2026-12-09",
      riskFreeRateSource: "BCB Copom decision (interim, manually maintained)",
    });

    await recordValuationHistory(
      db,
      "PBR4",
      { intrinsicFairValue: 30.5, mean: 31.2 },
      { currency: "BRL", source: "brapi", assumptions },
    );

    expect(db.logs).toHaveLength(1);
    const { sql, params } = db.logs[0];
    expect(sql).toContain("methodology_version");
    expect(sql).toContain("fundamentals_source");
    expect(sql).toContain("risk_free_rate_as_of");
    expect(sql).toContain("equity_risk_premium");
    expect(sql).toContain("cost_of_equity");
    expect(sql).toContain("cost_of_debt_after_tax");
    expect(sql).toContain("terminal_growth");
    expect(sql).toContain("ON CONFLICT(ticker, date) DO UPDATE SET");
    expect(sql).toContain("methodology_version = excluded.methodology_version");
    expect(sql).toContain("cost_of_debt_after_tax = excluded.cost_of_debt_after_tax");
    expect(sql).toContain("terminal_growth = excluded.terminal_growth");
    expect(sql.match(/\?/g)).toHaveLength(17);
    expect(params.slice(0, 15)).toEqual([
      "PBR4",
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      30.5,
      31.2,
      "BRL",
      "2026-12-discount-v1",
      "brapi",
      0.1375,
      "2026-12-09",
      0.055,
      1.35,
      assumptions.costOfEquity,
      assumptions.costOfDebt,
      assumptions.wacc,
      assumptions.terminalGrowth,
    ]);
    expect(typeof params[15]).toBe("number");
    expect(typeof params[16]).toBe("number");
  });

  it("stores NULL cost_of_debt_after_tax for financials where cost of debt is not applicable", async () => {
    const db = new FakeD1();
    const assumptions = buildValuationAssumptions({ ...ITUB_MOCK, sector: "Banks" });
    await recordValuationHistory(
      db,
      "ITUB4",
      { intrinsicFairValue: 35 },
      { currency: "BRL", source: "brapi", assumptions },
    );
    expect(db.logs[0].params[12]).toBeNull();
    expect(db.logs[0].params[13]).toBeCloseTo(assumptions.wacc, 10);
  });

  it("returns NULL assumption fields for legacy rows without hiding base history", async () => {
    const db = new FakeD1();
    db.rows = [
      {
        date: "2026-12-01",
        intrinsic_fair_value: 22.5,
        raw_family_average: 23.1,
        methodology_version: null,
        fundamentals_source: null,
        risk_free_rate: null,
        risk_free_rate_as_of: null,
        equity_risk_premium: null,
        beta: null,
        cost_of_equity: null,
        cost_of_debt_after_tax: null,
        wacc: null,
        terminal_growth: null,
      },
      {
        date: "2026-12-02",
        intrinsic_fair_value: 24.5,
        raw_family_average: null,
      },
    ];

    const history = await getValuationHistory(db, "PBR4");
    expect(history).toEqual([
      {
        date: "2026-12-01",
        intrinsicFairValue: 22.5,
        rawFamilyAverage: 23.1,
        methodologyVersion: null,
        fundamentalsSource: null,
        riskFreeRate: null,
        riskFreeRateAsOf: null,
        equityRiskPremium: null,
        beta: null,
        costOfEquity: null,
        costOfDebtAfterTax: null,
        wacc: null,
        terminalGrowth: null,
      },
      {
        date: "2026-12-02",
        intrinsicFairValue: 24.5,
        rawFamilyAverage: null,
        methodologyVersion: null,
        fundamentalsSource: null,
        riskFreeRate: null,
        riskFreeRateAsOf: null,
        equityRiskPremium: null,
        beta: null,
        costOfEquity: null,
        costOfDebtAfterTax: null,
        wacc: null,
        terminalGrowth: null,
      },
    ]);
  });

  it("maps persisted methodology and discount-rate fields for new rows", async () => {
    const db = new FakeD1();
    db.rows = [
      {
        date: "2026-12-20",
        intrinsic_fair_value: 40,
        raw_family_average: 41,
        methodology_version: "2026-12-discount-v1",
        fundamentals_source: "yahoo",
        risk_free_rate: 0.1375,
        risk_free_rate_as_of: "2026-12-09",
        equity_risk_premium: 0.055,
        beta: 1.2,
        cost_of_equity: 0.2035,
        cost_of_debt_after_tax: 0.10725,
        wacc: 0.19,
        terminal_growth: 0.045,
      },
    ];
    const [point] = await getValuationHistory(db, "WEGE3");
    expect(point).toMatchObject({
      date: "2026-12-20",
      intrinsicFairValue: 40,
      rawFamilyAverage: 41,
      methodologyVersion: "2026-12-discount-v1",
      fundamentalsSource: "yahoo",
      riskFreeRate: 0.1375,
      riskFreeRateAsOf: "2026-12-09",
      equityRiskPremium: 0.055,
      beta: 1.2,
      costOfEquity: 0.2035,
      costOfDebtAfterTax: 0.10725,
      wacc: 0.19,
      terminalGrowth: 0.045,
    });
  });

  it("skips the INSERT entirely when the headline is withheld", async () => {
    const db = new FakeD1();
    const assumptions = buildValuationAssumptions({ ...PBR_MOCK });

    await recordValuationHistory(
      db,
      "PBR4",
      { intrinsicFairValue: null, headlineStatus: "withheld" },
      { currency: "BRL", source: "brapi", assumptions },
    );

    expect(db.logs).toHaveLength(0);
  });
});
