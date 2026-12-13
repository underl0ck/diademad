import { describe, it, expect } from "vitest";
import { peModel } from "../models/pe";
import { ddmModel } from "../models/ddm";
import { dcfModel } from "../models/dcf";
import { dividendGrowthModel } from "../models/dividend-growth";
import { dividendMultistageModel } from "../models/dividend-multistage";
import { ITUB_MOCK, PBR_MOCK, NEG_MOCK } from "../../mock/fundamentals";

describe("P/E model", () => {
  it("computes fair value for ITUB from peer median P/E", () => {
    const r = peModel(ITUB_MOCK);
    expect(r.status).toBe("ok");
    if (r.status === "ok") {
      // peer P/Es: 7.2, 8.1, 6.0 → median 7.2; epsForward 0.88
      expect(r.fairValue).toBeCloseTo(0.88 * 7.2, 5);
      expect(r.inputs.peerMedianPE).toBeCloseTo(7.2, 5);
    }
  });
  it("falls back to trailing EPS when forward EPS is null", () => {
    const r = peModel({ ...ITUB_MOCK, epsForward: null });
    expect(r.status).toBe("ok");
    if (r.status === "ok") expect(r.fairValue).toBeCloseTo(0.8 * 7.2, 5);
  });
  it("returns n/a with negative_earnings when forward EPS <= 0", () => {
    const r = peModel(NEG_MOCK);
    expect(r.status).toBe("n/a");
    if (r.status === "n/a") expect(r.reason).toBe("negative_earnings");
  });
});

describe("DDM model", () => {
  it("computes fair value for ITUB", () => {
    const r = ddmModel(ITUB_MOCK);
    expect(r.status).toBe("ok");
    if (r.status === "ok") {
      expect(r.fairValue).toBeGreaterThan(0);
      expect(r.inputs.dps).toBe(ITUB_MOCK.dividendPerShare);
      expect(r.assumptions).toEqual([]);
    }
  });
  it("returns n/a with no_dividend when DPS is zero", () => {
    const r = ddmModel(NEG_MOCK);
    expect(r.status).toBe("n/a");
    if (r.status === "n/a") expect(["no_dividend", "no_dividends", "low_dividend_yield"]).toContain(r.reason);
  });
});

describe("bank dividend caps", () => {
  const explosive = { ...ITUB_MOCK, sector: "Banks", dividendPerShare: 2 };

  it("caps DDM, dividend growth, and multistage at 3x price for banks", () => {
    for (const model of [ddmModel, dividendGrowthModel, dividendMultistageModel]) {
      const r = model(explosive);
      expect(r.status).toBe("ok");
      if (r.status === "ok") {
        expect(r.fairValue).toBeCloseTo(explosive.currentPrice * 3, 5);
      }
    }
  });

  it("applies the same cap to legacy Financials", () => {
    const r = ddmModel({ ...explosive, sector: "Financials" });
    expect(r.status).toBe("ok");
    if (r.status === "ok") expect(r.fairValue).toBeCloseTo(explosive.currentPrice * 3, 5);
  });

  it("does not cap dividend models outside banks/financials", () => {
    const r = ddmModel({ ...explosive, sector: "Technology" });
    expect(r.status).toBe("ok");
    if (r.status === "ok") expect(r.fairValue).toBeGreaterThan(explosive.currentPrice * 3);
  });

  it("normalizes unsustainable dividends to EPS across all dividend models", () => {
    const unsustainable = {
      ...ITUB_MOCK,
      sector: "Technology",
      dividendPerShare: 1.6,
      payoutRatio: 2.11,
      epsTTM: 0.8,
    };

    for (const model of [ddmModel, dividendGrowthModel, dividendMultistageModel]) {
      const result = model(unsustainable);
      const unnormalized = model({ ...unsustainable, payoutRatio: 1 });
      expect(result.status).toBe("ok");
      expect(unnormalized.status).toBe("ok");
      if (result.status === "ok" && unnormalized.status === "ok") {
        expect(result.fairValue).toBeLessThan(unnormalized.fairValue);
        expect(result.inputs.dps).toBe(unsustainable.epsTTM);
        expect(result.inputs.rawDps).toBe(unsustainable.dividendPerShare);
        expect(result.assumptions).toEqual(["dividend_normalized_for_sustainability"]);
      }
    }
  });
});

describe("DCF model", () => {
  it("computes fair value for PBR and is n/a for financials (ITUB)", () => {
    const itub = dcfModel(ITUB_MOCK);
    const pbr = dcfModel(PBR_MOCK);
    expect(itub.status).toBe("n/a");
    if (itub.status === "n/a") expect(itub.reason).toBe("invalid_for_financials");
    expect(pbr.status).toBe("ok");
    if (pbr.status === "ok") expect(pbr.fairValue).toBeGreaterThan(0);
  });

  it("returns a 3x3 WACC and terminal-growth sensitivity matrix", () => {
    const result = dcfModel(PBR_MOCK);

    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.sensitivity).toBeDefined();
      const sensitivity = result.sensitivity!;
      expect(sensitivity.wacc).toEqual([
        result.inputs.wacc - 0.01,
        result.inputs.wacc,
        result.inputs.wacc + 0.01,
      ]);
      expect(sensitivity.growth).toEqual([
        PBR_MOCK.longTermGrowthRate - 0.005,
        PBR_MOCK.longTermGrowthRate,
        PBR_MOCK.longTermGrowthRate + 0.005,
      ]);
      expect(sensitivity.grid).toHaveLength(3);
      expect(sensitivity.grid.every((row) => row.length === 3)).toBe(true);
      expect(sensitivity.grid[1][1]).toBeCloseTo(result.fairValue, 10);
      expect(sensitivity.grid.flat().every((value) => value === null || Number.isFinite(value))).toBe(true);
    }
  });

  it("returns n/a with negative_fcf when FCF <= 0", () => {
    const r = dcfModel(NEG_MOCK);
    expect(r.status).toBe("n/a");
    if (r.status === "n/a") expect(r.reason).toBe("negative_fcf");
  });
});
