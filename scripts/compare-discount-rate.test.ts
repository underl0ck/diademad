import { describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  DEFAULT_FIXTURE_DIR,
  DEFAULT_OUTPUT_PATH,
  PANEL_TICKERS,
  buildBaseline,
  compareBaselines,
  evaluateFixture,
  familyDispersionOf,
  formatComparisonReport,
  invariantViolationsForRow,
  loadPanelFixtures,
  parseCliArgs,
  runCli,
  writeBaseline,
  type BaselineOutput,
  type BaselineTickerRow,
} from "./compare-discount-rate";
import type { FrozenFundamentals } from "./compare-discount-rate";

function loadFixture(ticker: string): FrozenFundamentals {
  const file = path.join(DEFAULT_FIXTURE_DIR, `${ticker}.json`);
  return JSON.parse(fs.readFileSync(file, "utf8")) as FrozenFundamentals;
}

describe("discount-rate baseline fixtures", () => {
  it("loads the locally available panel and reports missing tickers without fetching", () => {
    const { fixtures, missingTickers } = loadPanelFixtures();
    expect(missingTickers).toEqual(["JBSS3", "EGIE3"]);
    expect(fixtures).toHaveLength(16);
    expect(fixtures.map((entry) => entry.ticker)).not.toContain("JBSS3");
    expect(fixtures.map((entry) => entry.ticker)).not.toContain("EGIE3");
    expect(PANEL_TICKERS).toContain("WEGE3");
    expect(PANEL_TICKERS).toContain("GRND3");

    for (const { ticker, fundamentals } of fixtures) {
      expect(fundamentals.ticker).toBe(ticker);
      expect(fundamentals.currency).toBe("BRL");
      expect(fundamentals.source).toMatch(/^(yahoo|brapi)$/);
      expect(fundamentals.asOf).toMatch(/^2026-12-/);
      expect("assumptions" in fundamentals).toBe(false);
      expect(Number.isFinite(fundamentals.currentPrice)).toBe(true);
      expect(Array.isArray(fundamentals.peers)).toBe(true);
    }
  });
});

describe("current valuation pipeline on frozen fixtures", () => {
  it("evaluates WEGE3 with the current capped-growth and dividend inputs", () => {
    const row = evaluateFixture(loadFixture("WEGE3"));

    expect(row.ticker).toBe("WEGE3");
    expect(row.source).toBe("yahoo");
    expect(row.asOf).toBe("2026-12-19T18:21:02.722Z");
    expect(row.price).toBe(47.31);
    expect(row.riskFreeRate).toBeCloseTo(0.07, 8);
    expect(row.rawBeta).toBeNull();
    expect(row.clampedBeta).toBeCloseTo(0.8, 8);
    expect(row.equityRiskPremium).toBeCloseTo(0.055, 8);
    expect(row.costOfEquity).toBeCloseTo(0.114, 8);
    expect(row.costOfDebtRaw).toBeCloseTo(0.027429661451897534, 10);
    expect(row.costOfDebt).toBeCloseTo(0.03, 8);
    expect(row.costOfDebtWasClamped).toBe(true);
    expect(row.effectiveTaxRate).toBeCloseTo(0.16835706668293307, 10);
    expect(row.wacc).toBeCloseTo(0.11176020454140109, 10);
    expect(row.terminalGrowth).toBeCloseTo(0.025, 8);
    expect(row.initialGrowth).toBeCloseTo(0.1, 8);
    expect(row.growthSource).toBe("capped_historical");
    expect(row.intrinsicFairValue).toBeCloseTo(24.29139424984459, 8);
    expect(row.familyMedians.cash_flow).toBeCloseTo(32.024507937285904, 8);
    expect(row.familyMedians.market).toBeCloseTo(60.6, 8);
    expect(row.flags).toEqual({ rdAboveRe: false, waccAboveRe: false, reAtOrBelowSelic: true });
    expect(row.modelCounts.cash_flow).toEqual({ total: 8, ok: 8, na: 0 });
    expect(row.modelCounts.asset).toEqual({ total: 2, ok: 0, na: 2 });
    expect(row.naReasonCounts).toEqual({ not_asset_heavy: 2 });
    expect(row.familyDispersion).toBeCloseTo(0.9451962430704661, 8);
    expect(row.intrinsicModels.every((model) => model.category !== "market")).toBe(true);
  });

  it("evaluates GRND3 with the current cost-of-debt ceiling and invariant flags", () => {
    const row = evaluateFixture(loadFixture("GRND3"));

    expect(row.source).toBe("yahoo");
    expect(row.costOfEquity).toBeCloseTo(0.114, 8);
    expect(row.costOfDebtRaw).toBeCloseTo(0.20260171694745052, 10);
    expect(row.costOfDebt).toBeCloseTo(0.15, 8);
    expect(row.costOfDebtWasClamped).toBe(true);
    expect(row.wacc).toBeCloseTo(0.11478916708513286, 10);
    expect(row.initialGrowth).toBeCloseTo(0.00827666308251862, 10);
    expect(row.growthSource).toBe("historical");
    expect(row.flags).toEqual({ rdAboveRe: true, waccAboveRe: true, reAtOrBelowSelic: true });
    expect(invariantViolationsForRow(row)).toEqual(
      expect.arrayContaining(["rd_above_re", "wacc_above_re", "re_at_or_below_selic"]),
    );
    expect(row.intrinsicFairValue).toBeCloseTo(4.676348714623914, 8);
    expect(row.familyMedians.cash_flow).toBeCloseTo(4.862780282956562, 8);
  });

  it("evaluates every local fixture deterministically without network access", () => {
    const first = buildBaseline({ generatedAt: "2026-12-20T00:00:00.000Z" });
    const second = buildBaseline({ generatedAt: "2026-12-20T00:00:00.000Z" });
    expect(second).toEqual(first);
    expect(first.tickers).toHaveLength(16);
    expect(first.missingTickers).toEqual(["JBSS3", "EGIE3"]);
    expect(first.tickers.map((row) => row.ticker)).toEqual(
      PANEL_TICKERS.filter((ticker) => !first.missingTickers.includes(ticker)),
    );
    for (const row of first.tickers) {
      expect(Number.isFinite(row.costOfEquity)).toBe(true);
      expect(Number.isFinite(row.wacc)).toBe(true);
      expect(Number.isFinite(row.terminalGrowth)).toBe(true);
      expect(Number.isFinite(row.initialGrowth)).toBe(true);
      expect(row.intrinsicModels.length).toBeGreaterThan(0);
      expect(row.flags.reAtOrBelowSelic).toBe(row.costOfEquity <= 0.1375);
    }
    const mglu = first.tickers.find((row) => row.ticker === "MGLU3");
    expect(mglu?.clampedBeta).toBe(2);
    expect(mglu?.costOfEquity).toBeCloseTo(0.18, 8);
    expect(mglu?.flags.reAtOrBelowSelic).toBe(false);
  });

  it("computes family dispersion from intrinsic family medians only and uses the formula", () => {
    expect(
      familyDispersionOf({
        cash_flow: 10,
        earnings: 20,
        multiple: null,
        dividend: null,
        asset: null,
        market: 999,
      }),
    ).toBeCloseTo((20 - 10) / 15, 10);
    expect(
      familyDispersionOf({
        cash_flow: 10,
        earnings: null,
        multiple: null,
        dividend: null,
        asset: null,
        market: 20,
      }),
    ).toBeNull();
  });

  it("writes a baseline JSON file with the expected schema", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "discount-rate-"));
    try {
      const outPath = path.join(tmpDir, "baseline.json");
      const baseline = buildBaseline({ generatedAt: "fixed" });
      writeBaseline(outPath, baseline);
      const roundTrip = JSON.parse(fs.readFileSync(outPath, "utf8")) as BaselineOutput;
      expect(roundTrip).toEqual(baseline);
      expect(roundTrip.schemaVersion).toBe(1);
      expect(roundTrip.selicReference).toBe(0.1375);
      expect(roundTrip.missingTickers).toEqual(["JBSS3", "EGIE3"]);
      expect(roundTrip.tickers).toHaveLength(16);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe("--compare baseline diff", () => {
  const baseRow = (overrides: Partial<BaselineTickerRow> = {}): BaselineTickerRow => ({
    ticker: "TEST3",
    source: "yahoo",
    asOf: "2026-12-19T00:00:00.000Z",
    price: 10,
    riskFreeRate: 0.07,
    rawBeta: null,
    clampedBeta: 0.8,
    equityRiskPremium: 0.055,
    costOfEquity: 0.114,
    costOfDebtRaw: 0.03,
    costOfDebt: 0.03,
    costOfDebtWasClamped: false,
    effectiveTaxRate: 0.34,
    wacc: 0.11,
    terminalGrowth: 0.025,
    initialGrowth: 0.05,
    growthSource: "historical",
    familyMedians: {
      cash_flow: 12,
      earnings: 8,
      multiple: null,
      dividend: null,
      asset: null,
      market: 99,
    },
    intrinsicFairValue: 9,
    familyDispersion: 0.4,
    modelCounts: {
      cash_flow: { total: 1, ok: 1, na: 0 },
      earnings: { total: 1, ok: 1, na: 0 },
      multiple: { total: 0, ok: 0, na: 0 },
      dividend: { total: 0, ok: 0, na: 0 },
      asset: { total: 0, ok: 0, na: 0 },
      market: { total: 1, ok: 1, na: 0 },
    },
    naReasonCounts: {},
    warnings: [],
    flags: { rdAboveRe: false, waccAboveRe: false, reAtOrBelowSelic: true },
    intrinsicModels: [
      { modelId: "dcf", modelName: "DCF", category: "cash_flow", fairValue: 12 },
      { modelId: "pe", modelName: "P/E", category: "earnings", fairValue: 8 },
    ],
    ...overrides,
  });

  const makeBaseline = (rows: BaselineTickerRow[]): BaselineOutput => ({
    schemaVersion: 1,
    harness: "compare-discount-rate",
    pipelineCacheKey: "v32:valuation",
    selicReference: 0.1375,
    generatedAt: "fixed",
    panel: ["TEST3"],
    missingTickers: [],
    tickers: rows,
  });

  it("reports dispersion changes, sign flips, outliers, and invariant violations", () => {
    const before = makeBaseline([
      baseRow({
        ticker: "TEST3",
        intrinsicFairValue: 9,
        familyDispersion: 0.4,
        flags: { rdAboveRe: true, waccAboveRe: false, reAtOrBelowSelic: true },
        intrinsicModels: [
          { modelId: "dcf", modelName: "DCF", category: "cash_flow", fairValue: 12 },
          { modelId: "pe", modelName: "P/E", category: "earnings", fairValue: 8 },
        ],
      }),
      baseRow({
        ticker: "OTHER3",
        intrinsicFairValue: 11,
        price: 10,
        intrinsicModels: [
          { modelId: "dcf", modelName: "DCF", category: "cash_flow", fairValue: 25 },
        ],
      }),
    ]);
    const after = makeBaseline([
      baseRow({
        ticker: "TEST3",
        intrinsicFairValue: 11,
        price: 10,
        familyDispersion: 0.7,
        flags: { rdAboveRe: false, waccAboveRe: false, reAtOrBelowSelic: true },
        intrinsicModels: [
          { modelId: "dcf", modelName: "DCF", category: "cash_flow", fairValue: 25 },
          { modelId: "pe", modelName: "P/E", category: "earnings", fairValue: 8 },
        ],
      }),
      baseRow({
        ticker: "OTHER3",
        intrinsicFairValue: 11,
        price: 10,
        intrinsicModels: [
          { modelId: "dcf", modelName: "DCF", category: "cash_flow", fairValue: 12 },
        ],
      }),
    ]);

    const comparison = compareBaselines(before, after);
    expect(comparison.commonTickers).toEqual(["TEST3", "OTHER3"]);
    expect(comparison.dispersionChanges.find((c) => c.ticker === "TEST3")).toMatchObject({
      before: 0.4,
      after: 0.7,
      delta: 0.7 - 0.4,
    });
    expect(comparison.signFlips.map((flip) => flip.ticker)).toEqual(["TEST3"]);
    expect(comparison.signFlips[0]).toMatchObject({
      beforeSign: -1,
      afterSign: 1,
    });
    expect(comparison.outliers.added.map((entry) => `${entry.ticker}:${entry.item.modelId}`)).toEqual([
      "TEST3:dcf",
    ]);
    expect(comparison.outliers.resolved.map((entry) => `${entry.ticker}:${entry.item.modelId}`)).toEqual([
      "OTHER3:dcf",
    ]);
    expect(
      comparison.invariantViolations.find((entry) => entry.ticker === "TEST3"),
    ).toMatchObject({
      before: ["rd_above_re", "re_at_or_below_selic"],
      after: ["re_at_or_below_selic"],
      resolved: ["rd_above_re"],
    });

    const report = formatComparisonReport(comparison);
    expect(report).toContain("## Family dispersion change");
    expect(report).toContain("## Sign flips");
    expect(report).toContain("## Outliers");
    expect(report).toContain("## Invariant violations");
    expect(report).toContain("TEST3");
    expect(report).not.toMatch(/analyst target|target price/i);
  });

  it("supports CLI argument parsing and compare mode output", () => {
    expect(parseCliArgs([])).toEqual({
      mode: "baseline",
      outputPath: DEFAULT_OUTPUT_PATH,
      fixtureDir: DEFAULT_FIXTURE_DIR,
    });
    expect(parseCliArgs(["--help"])).toEqual({ mode: "help" });
    expect(parseCliArgs(["--output", "out.json"])).toEqual({
      mode: "baseline",
      outputPath: "out.json",
      fixtureDir: DEFAULT_FIXTURE_DIR,
    });
    expect(() => parseCliArgs(["--output"])).toThrow(/Usage/);
    expect(parseCliArgs(["--compare", "a.json", "b.json"])).toEqual({
      mode: "compare",
      beforePath: "a.json",
      afterPath: "b.json",
    });
    expect(() => parseCliArgs(["--compare", "a.json"])).toThrow(/Usage/);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "discount-rate-cli-"));
    try {
      const beforePath = path.join(tmpDir, "before.json");
      const afterPath = path.join(tmpDir, "after.json");
      writeBaseline(beforePath, makeBaseline([baseRow()]));
      writeBaseline(
        afterPath,
        makeBaseline([
          baseRow({
            intrinsicFairValue: 11,
            familyDispersion: 0.5,
            flags: { rdAboveRe: true, waccAboveRe: true, reAtOrBelowSelic: true },
          }),
        ]),
      );
      const output = runCli(["--compare", beforePath, afterPath]);
      expect(output).toContain("Discount-rate baseline comparison");
      expect(output).toContain("TEST3");
      expect(output).toContain("rd_above_re");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
