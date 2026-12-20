import { describe, it, expect } from "vitest";
import { headlineDecision } from "../headline";
import type { ConsensusFairValue } from "../valuation/types";

function baseConsensus(): ConsensusFairValue {
  return {
    fairValue: 100,
    intrinsicFairValue: 100,
    currencyMismatchSevere: false,
    currencyMismatchSafeSubset: false,
    marketExpectations: 120,
    median: 100,
    mean: 100,
    stdDev: 5,
    spread: 1.2,
    certainty: "high",
    dataQuality: "High",
    modelAgreement: "High",
    valuationUncertainty: "Low",
    applicableCount: 2,
    totalCount: 2,
    varianceVsPrice: 0.1,
    includedModels: ["dcf", "pe"],
    excluded: [],
    familyMedians: {
      cash_flow: 100,
      earnings: null,
      multiple: 100,
      dividend: null,
      asset: null,
      market: 120,
    },
    consensusClamped: false,
    rawIntrinsicMean: 100,
    intrinsicFamilyCount: 2,
    intrinsicModelCount: 2,
    singleModelHeadline: false,
    headlineStatus: "ok",
    headlineWithheldReasons: [],
  };
}

function withOverrides(
  consensus: ConsensusFairValue,
  overrides: Partial<ConsensusFairValue>,
): ConsensusFairValue {
  return { ...consensus, ...overrides };
}

describe("headlineDecision", () => {
  it("ok + High agreement shows number with bull tone", () => {
    const d = headlineDecision(withOverrides(baseConsensus(), { varianceVsPrice: 0.1 }), 100);
    expect(d.status).toBe("ok");
    expect(d.showNumber).toBe(true);
    expect(d.tone).toBe("bull");
    expect(d.reasonText).toBeNull();
  });

  it("ok + High agreement shows number with bear tone when downside", () => {
    const d = headlineDecision(withOverrides(baseConsensus(), { varianceVsPrice: -0.1 }), 100);
    expect(d.tone).toBe("bear");
    expect(d.showNumber).toBe(true);
  });

  it("ok + Medium agreement shows number with bull tone", () => {
    const d = headlineDecision(
      withOverrides(baseConsensus(), {
        modelAgreement: "Medium",
        valuationUncertainty: "Medium",
        varianceVsPrice: 0.1,
      }),
      100,
    );
    expect(d.tone).toBe("bull");
    expect(d.showNumber).toBe(true);
  });

  it("ok + Low agreement shows number with neutral tone", () => {
    const d = headlineDecision(
      withOverrides(baseConsensus(), {
        modelAgreement: "Low",
        valuationUncertainty: "High",
        varianceVsPrice: 0.1,
      }),
      100,
    );
    expect(d.tone).toBe("neutral");
    expect(d.showNumber).toBe(true);
  });

  it("withheld when clamped", () => {
    const d = headlineDecision(
      withOverrides(baseConsensus(), {
        headlineStatus: "withheld",
        headlineWithheldReasons: ["consensus_clamped"],
        consensusClamped: true,
        rawIntrinsicMean: 1000,
        intrinsicFairValue: 500,
        fairValue: 500,
      }),
      100,
    );
    expect(d.status).toBe("withheld");
    expect(d.showNumber).toBe(false);
    expect(d.tone).toBe("neutral");
    expect(d.reasonText).toBe("Models disagree too widely");
  });

  it("withheld when insufficient families", () => {
    const d = headlineDecision(
      withOverrides(baseConsensus(), {
        headlineStatus: "withheld",
        headlineWithheldReasons: ["insufficient_intrinsic_families"],
        intrinsicFamilyCount: 1,
        intrinsicModelCount: 1,
        singleModelHeadline: true,
      }),
      100,
    );
    expect(d.status).toBe("withheld");
    expect(d.showNumber).toBe(false);
    expect(d.tone).toBe("neutral");
    expect(d.reasonText).toBe("Not enough independent models");
  });

  it("withheld combines both reasons", () => {
    const d = headlineDecision(
      withOverrides(baseConsensus(), {
        headlineStatus: "withheld",
        headlineWithheldReasons: ["consensus_clamped", "insufficient_intrinsic_families"],
        consensusClamped: true,
        intrinsicFamilyCount: 1,
      }),
      100,
    );
    expect(d.reasonText).toBe("Models disagree too widely and Not enough independent models");
  });

  it("missing headlineStatus falls back to consensusClamped", () => {
    const c = withOverrides(baseConsensus(), {
      headlineStatus: undefined,
      headlineWithheldReasons: undefined,
      consensusClamped: true,
    });
    const d = headlineDecision(c, 100);
    expect(d.status).toBe("withheld");
    expect(d.showNumber).toBe(false);
  });

  it("missing headlineStatus and not clamped treats as ok", () => {
    const c = withOverrides(baseConsensus(), {
      headlineStatus: undefined,
      headlineWithheldReasons: undefined,
      consensusClamped: false,
    });
    const d = headlineDecision(c, 100);
    expect(d.status).toBe("ok");
    expect(d.showNumber).toBe(true);
  });

  it("no currentPrice still returns ok tone neutral when Low agreement", () => {
    const d = headlineDecision(
      withOverrides(baseConsensus(), {
        modelAgreement: "Low",
        valuationUncertainty: "High",
        varianceVsPrice: 0.1,
      }),
    );
    expect(d.tone).toBe("neutral");
    expect(d.showNumber).toBe(true);
  });

  it("no intrinsic value shows no number", () => {
    const d = headlineDecision(
      withOverrides(baseConsensus(), { intrinsicFairValue: null, fairValue: null }),
      100,
    );
    expect(d.showNumber).toBe(false);
    expect(d.tone).toBe("neutral");
  });
});
