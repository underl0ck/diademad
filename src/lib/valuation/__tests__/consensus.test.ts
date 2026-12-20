import { describe, it, expect } from "vitest";
import {
  buildConsensus,
  SEVERE_DIVERGENCE_HIGH,
  SEVERE_DIVERGENCE_LOW,
} from "../consensus";
import type { ModelCategory, ModelId, ModelResult } from "../types";
import { peModel } from "../models/pe";
import { ddmModel } from "../models/ddm";
import { dcfModel } from "../models/dcf";
import { ITUB_MOCK, NEG_MOCK } from "../../mock/fundamentals";

const models = (f: typeof ITUB_MOCK) => [peModel(f), ddmModel(f), dcfModel(f)];

function ok(
  modelId: ModelId,
  category: ModelCategory,
  fairValue: number,
  confidence = 1,
): ModelResult {
  return {
    status: "ok",
    modelId,
    modelName: modelId,
    category,
    fairValue,
    confidence,
    inputs: {},
    asOf: ITUB_MOCK.asOf,
  };
}

describe("buildConsensus", () => {
  it("surfaces fair value when severe mismatch has >=2 safe families", () => {
    const c = buildConsensus(
      [ok("dcf", "cash_flow", 900), ok("pe", "multiple", 300)],
      100,
      { epsDivergenceRatio: 0.19 },
    );
    expect(c.currencyMismatchSevere).toBe(true);
    expect(c.currencyMismatchSafeSubset).toBe(true);
    expect(c.intrinsicFairValue).not.toBeNull();
    expect(c.fairValue).not.toBeNull();
    expect(c.fairValue).toBeCloseTo(500, 5); // mean 600 clamped to 5× price
  });

  it("keeps fair value for non-severe EPS divergence", () => {
    const c = buildConsensus(
      [ok("dcf", "cash_flow", 80), ok("pe", "multiple", 120)],
      100,
      { epsDivergenceRatio: 0.85 },
    );
    expect(c.intrinsicFairValue).toBe(100);
    expect(c.currencyMismatchSevere).toBe(false);
  });

  it("keeps fair value when EPS divergence is absent", () => {
    const c = buildConsensus([ok("dcf", "cash_flow", 100)], 100);
    expect(c.intrinsicFairValue).toBe(100);
    expect(c.currencyMismatchSevere).toBe(false);
  });

  it("uses named severe-divergence boundaries", () => {
    const lowSevere = buildConsensus(
      [ok("dcf", "cash_flow", 100)],
      100,
      { epsDivergenceRatio: SEVERE_DIVERGENCE_LOW - 0.01 },
    );
    const lowNormal = buildConsensus(
      [ok("dcf", "cash_flow", 100)],
      100,
      { epsDivergenceRatio: SEVERE_DIVERGENCE_LOW + 0.01 },
    );
    const highSevere = buildConsensus(
      [ok("dcf", "cash_flow", 100)],
      100,
      { epsDivergenceRatio: SEVERE_DIVERGENCE_HIGH + 0.01 },
    );
    expect(lowSevere.currencyMismatchSevere).toBe(true);
    expect(lowNormal.currencyMismatchSevere).toBe(false);
    expect(highSevere.currencyMismatchSevere).toBe(true);
  });
  it("includes applicable models for ITUB (DCF excluded for financials)", () => {
    const c = buildConsensus(models(ITUB_MOCK), ITUB_MOCK.currentPrice);
    expect(c.applicableCount).toBe(2);
    expect(c.totalCount).toBe(3);
    expect(c.includedModels).toEqual(["pe", "ddm"]);
    expect(c.excluded[0]).toEqual({
      id: "dcf",
      reason: "invalid_for_financials",
      reasonCategory: "excluded_by_sector",
    });
    expect(c.fairValue).toBeGreaterThan(0);
    expect(c.familyMedians.multiple).not.toBeNull();
    expect(c.familyMedians.dividend).not.toBeNull();
    expect(c.familyMedians.cash_flow).toBeNull();
  });

  it("returns 0 and lists exclusions when every model is n/a", () => {
    const c = buildConsensus(models(NEG_MOCK), NEG_MOCK.currentPrice);
    expect(c.applicableCount).toBe(0);
    expect(c.fairValue).toBe(0);
    expect(c.excluded).toHaveLength(3);
    expect(c.excluded.map((e) => e.reason).sort()).toEqual(
      ["low_dividend_yield", "negative_earnings", "negative_fcf"]
    );
    expect(Object.values(c.familyMedians).every((value) => value === null)).toBe(true);
  });

  it("clamps a wildly out-of-band consensus to 5x current price", () => {
    const fake = [ok("dcf", "cash_flow", ITUB_MOCK.currentPrice * 100)];
    const c = buildConsensus(fake, ITUB_MOCK.currentPrice);
    expect(c.median).toBeCloseTo(ITUB_MOCK.currentPrice * 100, 5);
    expect(c.fairValue).toBeCloseTo(ITUB_MOCK.currentPrice * 5, 5);
  });

  it("equal-weights family medians instead of individual models", () => {
    const base = 100;
    const fake = [
      ok("dcf", "cash_flow", base * 0.8),
      ok("fcff", "cash_flow", base * 1.0),
      ok("fcfe", "cash_flow", base * 2.0),
      ok("pe", "multiple", base * 1.2),
    ];
    const c = buildConsensus(fake, base);
    expect(c.familyMedians.cash_flow).toBeCloseTo(base * 1.0, 5);
    expect(c.familyMedians.multiple).toBeCloseTo(base * 1.2, 5);
    expect(c.mean).toBeCloseTo(base * 1.1, 5);
    expect(c.fairValue).toBeCloseTo(base * 1.1, 5);
  });

  it("uses the median of family medians to suppress a single outlier", () => {
    const base = 100;
    const fake = [
      ok("dcf", "cash_flow", base * 0.9),
      ok("pe", "multiple", base * 1.0),
      ok("ddm", "dividend", base * 10),
    ];
    const c = buildConsensus(fake, base);
    expect(c.median).toBeCloseTo(base * 1.0, 5);
  });

  it("returns data quality, model agreement, and uncertainty labels", () => {
    const base = 100;
    const c = buildConsensus(
      [ok("dcf", "cash_flow", base), ok("pe", "multiple", base * 3)],
      base,
    );
    expect(c.dataQuality).toBe("High");
    expect(c.modelAgreement).toBe("Low");
    expect(c.valuationUncertainty).toBe("High");
  });

  it("separates analyst market expectations from intrinsic consensus", () => {
    const base = 100;
    const fake = [
      ok("dcf", "cash_flow", base),
      ok("analyst_consensus", "market", base * 3),
    ];
    const c = buildConsensus(fake, base);

    expect(c.intrinsicFairValue).toBeCloseTo(base, 5);
    expect(c.fairValue).toBeCloseTo(base, 5);
    expect(c.mean).toBeCloseTo(base, 5);
    expect(c.median).toBeCloseTo(base, 5);
    expect(c.marketExpectations).toBeCloseTo(base * 3, 5);
    expect(c.varianceVsPrice).toBeCloseTo(0, 5);
    expect(c.applicableCount).toBe(1);
    expect(c.includedModels).toEqual(["dcf"]);
  });

  it("keeps market expectations when no intrinsic family is applicable", () => {
    const base = 100;
    const c = buildConsensus([ok("analyst_consensus", "market", base * 3)], base);

    expect(c.intrinsicFairValue).toBe(0);
    expect(c.fairValue).toBe(0);
    expect(c.marketExpectations).toBeCloseTo(base * 3, 5);
    expect(c.applicableCount).toBe(0);
    expect(c.includedModels).toEqual([]);
  });

  it("equal-weights non-market family medians for intrinsic fair value", () => {
    const base = 100;
    const fake = [
      ok("dcf", "cash_flow", base),
      ok("pe", "multiple", base * 1.2),
      ok("ddm", "dividend", base * 0.9),
      ok("analyst_consensus", "market", base * 3),
    ];
    const c = buildConsensus(fake, base);

    expect(c.intrinsicFairValue).toBeCloseTo((base + base * 1.2 + base * 0.9) / 3, 5);
    expect(c.marketExpectations).toBeCloseTo(base * 3, 5);
    expect(c.includedModels).not.toContain("analyst_consensus");
    expect(c.applicableCount).toBe(c.includedModels.length);
  });

  it("excludes market family from includedModels", () => {
    const base = 100;
    const fake = [
      ok("dcf", "cash_flow", base),
      ok("pe", "multiple", base * 1.2),
      ok("analyst_consensus", "market", base * 3),
    ];
    const c = buildConsensus(fake, base);

    expect(c.includedModels).toEqual(["dcf", "pe"]);
    expect(c.includedModels).not.toContain("analyst_consensus");
  });

  it("applicableCount equals includedModels length", () => {
    const base = 100;
    const fake = [
      ok("dcf", "cash_flow", base),
      ok("pe", "multiple", base * 1.2),
      ok("ddm", "dividend", base * 0.9),
      ok("analyst_consensus", "market", base * 3),
    ];
    const c = buildConsensus(fake, base);

    expect(c.applicableCount).toBe(3);
    expect(c.includedModels.length).toBe(3);
  });

  it("missing family does not affect the average denominator", () => {
    const base = 100;
    const fake = [
      ok("dcf", "cash_flow", base),
      ok("pe", "multiple", base * 1.2),
      ok("analyst_consensus", "market", base * 3),
    ];
    const c = buildConsensus(fake, base);

    // Only cash_flow and multiple are non-null intrinsic families
    expect(c.intrinsicFairValue).toBeCloseTo((base + base * 1.2) / 2, 5);
    expect(c.applicableCount).toBe(2);
  });

  describe("currency mismatch safe subset", () => {
    it("surfaces fair value when severe mismatch has >=2 safe families", () => {
      const c = buildConsensus(
        [
          ok("cap_earnings", "earnings", 2.21),
          ok("ddm", "dividend", 2.11),
        ],
        2.64,
        { epsDivergenceRatio: 0.19 },
      );
      expect(c.currencyMismatchSevere).toBe(true);
      expect(c.currencyMismatchSafeSubset).toBe(true);
      expect(c.intrinsicFairValue).not.toBeNull();
      expect(c.fairValue).not.toBeNull();
      expect(c.fairValue).toBeCloseTo((2.21 + 2.11) / 2, 5);
      expect(c.varianceVsPrice).toBeCloseTo(((2.21 + 2.11) / 2 - 2.64) / 2.64, 5);
    });

    it("keeps fair value null when severe mismatch has only 1 safe family", () => {
      const c = buildConsensus(
        [ok("cap_earnings", "earnings", 2.21)],
        2.64,
        { epsDivergenceRatio: 0.19 },
      );
      expect(c.currencyMismatchSevere).toBe(true);
      expect(c.currencyMismatchSafeSubset).toBe(false);
      expect(c.intrinsicFairValue).toBeNull();
      expect(c.fairValue).toBeNull();
      expect(c.varianceVsPrice).toBe(0);
    });

    it("is unaffected when no currency mismatch", () => {
      const c = buildConsensus(
        [ok("dcf", "cash_flow", 100), ok("pe", "multiple", 120)],
        100,
      );
      expect(c.currencyMismatchSevere).toBe(false);
      expect(c.currencyMismatchSafeSubset).toBe(false);
      expect(c.intrinsicFairValue).toBe(110);
    });
  });

  describe("headline withhold state", () => {
    it("exposes new headline keys while keeping old keys unchanged", () => {
      const c = buildConsensus(
        [ok("dcf", "cash_flow", 100), ok("pe", "multiple", 120)],
        100,
      );
      expect(typeof c.consensusClamped).toBe("boolean");
      expect(typeof c.rawIntrinsicMean).toBe("number");
      expect(typeof c.intrinsicFamilyCount).toBe("number");
      expect(typeof c.intrinsicModelCount).toBe("number");
      expect(typeof c.singleModelHeadline).toBe("boolean");
      expect(c.headlineStatus).toBe("ok");
      expect(Array.isArray(c.headlineWithheldReasons)).toBe(true);
      expect(c.headlineWithheldReasons).toEqual([]);
      // Old keys unchanged
      expect(c.fairValue).toBe(110);
      expect(c.intrinsicFairValue).toBe(110);
      expect(c.mean).toBe(110);
    });

    it("withholds when the clamp changes the value (upper bound)", () => {
      const c = buildConsensus([ok("dcf", "cash_flow", 1000)], 100);
      expect(c.consensusClamped).toBe(true);
      expect(c.rawIntrinsicMean).toBe(1000);
      expect(c.intrinsicFairValue).toBe(500);
      expect(c.headlineStatus).toBe("withheld");
      expect(c.headlineWithheldReasons).toContain("consensus_clamped");
    });

    it("withholds when the clamp changes the value (lower bound)", () => {
      const c = buildConsensus([ok("dcf", "cash_flow", 10)], 100);
      expect(c.consensusClamped).toBe(true);
      expect(c.rawIntrinsicMean).toBe(10);
      expect(c.intrinsicFairValue).toBe(20);
      expect(c.headlineStatus).toBe("withheld");
      expect(c.headlineWithheldReasons).toContain("consensus_clamped");
    });

    it("does not withhold when the mean is exactly at the clamp bound", () => {
      const c = buildConsensus(
        [ok("dcf", "cash_flow", 500), ok("pe", "multiple", 500)],
        100,
      );
      expect(c.consensusClamped).toBe(false);
      expect(c.headlineStatus).toBe("ok");
      expect(c.headlineWithheldReasons).toEqual([]);
    });

    it("does not withhold when the mean is exactly at the lower clamp bound", () => {
      const c = buildConsensus(
        [ok("dcf", "cash_flow", 20), ok("pe", "multiple", 20)],
        100,
      );
      expect(c.consensusClamped).toBe(false);
      expect(c.headlineStatus).toBe("ok");
      expect(c.headlineWithheldReasons).toEqual([]);
    });

    it("withholds when only one intrinsic family applies", () => {
      const c = buildConsensus(
        [ok("dcf", "cash_flow", 100), ok("fcff", "cash_flow", 110)],
        100,
      );
      expect(c.intrinsicFamilyCount).toBe(1);
      expect(c.intrinsicModelCount).toBe(2);
      expect(c.singleModelHeadline).toBe(false);
      expect(c.headlineStatus).toBe("withheld");
      expect(c.headlineWithheldReasons).toContain("insufficient_intrinsic_families");
    });

    it("does not withhold when two intrinsic families apply", () => {
      const c = buildConsensus(
        [ok("dcf", "cash_flow", 100), ok("pe", "multiple", 120)],
        100,
      );
      expect(c.intrinsicFamilyCount).toBe(2);
      expect(c.headlineStatus).toBe("ok");
      expect(c.headlineWithheldReasons).toEqual([]);
    });

    it("marks singleModelHeadline when exactly one ok intrinsic model exists", () => {
      const c = buildConsensus([ok("dcf", "cash_flow", 100)], 100);
      expect(c.intrinsicModelCount).toBe(1);
      expect(c.singleModelHeadline).toBe(true);
      expect(c.headlineStatus).toBe("withheld");
      expect(c.headlineWithheldReasons).toContain("insufficient_intrinsic_families");
    });

    it("withholds in the early-return path (no intrinsic family)", () => {
      const c = buildConsensus(models(NEG_MOCK), NEG_MOCK.currentPrice);
      expect(c.intrinsicFamilyCount).toBe(0);
      expect(c.headlineStatus).toBe("withheld");
      expect(c.headlineWithheldReasons).toContain("insufficient_intrinsic_families");
      expect(c.consensusClamped).toBe(false);
    });

    it("withholds when severe currency mismatch leaves only one safe family", () => {
      const c = buildConsensus(
        [ok("cap_earnings", "earnings", 2.21)],
        2.64,
        { epsDivergenceRatio: 0.19 },
      );
      expect(c.currencyMismatchSevere).toBe(true);
      expect(c.intrinsicFamilyCount).toBe(1);
      expect(c.headlineStatus).toBe("withheld");
      expect(c.headlineWithheldReasons).toContain("insufficient_intrinsic_families");
      expect(c.intrinsicFairValue).toBeNull();
      expect(c.fairValue).toBeNull();
    });

    it("combines both reasons when clamped and single family", () => {
      const c = buildConsensus([ok("dcf", "cash_flow", 1000)], 100);
      expect(c.headlineStatus).toBe("withheld");
      expect(c.headlineWithheldReasons).toEqual([
        "consensus_clamped",
        "insufficient_intrinsic_families",
      ]);
    });
  });
});
