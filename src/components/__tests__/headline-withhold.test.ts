import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import type { ConsensusFairValue } from "../../lib/valuation/types";
import { ConsensusCard } from "../ConsensusCard";
import { ConsumerConsensusCard } from "../ConsumerConsensusCard";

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

function withStatus(
  consensus: ConsensusFairValue,
  overrides: Partial<ConsensusFairValue>,
): ConsensusFairValue {
  return { ...consensus, ...overrides };
}

describe("ConsensusCard headline withhold", () => {
  it("renders fair value and variance when ok", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConsensusCard, {
        consensus: baseConsensus(),
        currentPrice: 100,
        currency: "USD",
        sector: "Technology",
      }),
    );
    expect(html).toContain("$100.00");
    expect(html).toContain("Undervalued · 10.00% vs. $100.00");
    expect(html).not.toContain("Fair value withheld");
  });

  it("renders variance in bull/bear color when ok and Medium/High agreement", () => {
    for (const agreement of ["Medium", "High"] as const) {
      const html = renderToStaticMarkup(
        React.createElement(ConsensusCard, {
          consensus: withStatus(baseConsensus(), {
            modelAgreement: agreement,
            valuationUncertainty: agreement === "High" ? "Low" : "Medium",
            varianceVsPrice: 0.1,
          }),
          currentPrice: 100,
          currency: "USD",
          sector: "Technology",
        }),
      );
      expect(html).toContain("text-bull");
    }
  });

  it("renders withheld line with clamp reason when clamped", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConsensusCard, {
        consensus: withStatus(baseConsensus(), {
          headlineStatus: "withheld",
          headlineWithheldReasons: ["consensus_clamped"],
          consensusClamped: true,
          rawIntrinsicMean: 1000,
          intrinsicFairValue: 500,
          fairValue: 500,
        }),
        currentPrice: 100,
        currency: "USD",
        sector: "Technology",
      }),
    );
    expect(html).toContain("Fair value withheld");
    expect(html).toContain("Models disagree too widely");
    expect(html).not.toContain("$500.00");
    expect(html).not.toContain("Undervalued");
  });

  it("renders withheld line with coverage reason when one family", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConsensusCard, {
        consensus: withStatus(baseConsensus(), {
          headlineStatus: "withheld",
          headlineWithheldReasons: ["insufficient_intrinsic_families"],
          intrinsicFamilyCount: 1,
          intrinsicModelCount: 1,
          singleModelHeadline: true,
        }),
        currentPrice: 100,
        currency: "USD",
        sector: "Technology",
      }),
    );
    expect(html).toContain("Fair value withheld");
    expect(html).toContain("Not enough independent models");
    expect(html).not.toContain("Undervalued");
  });

  it("does not draw a clamp note when withheld", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConsensusCard, {
        consensus: withStatus(baseConsensus(), {
          headlineStatus: "withheld",
          headlineWithheldReasons: ["consensus_clamped"],
          consensusClamped: true,
          rawIntrinsicMean: 1000,
          intrinsicFairValue: 500,
          fairValue: 500,
        }),
        currentPrice: 100,
        currency: "USD",
        sector: "Technology",
      }),
    );
    expect(html).not.toContain("clamped to [0.2×, 5×]");
  });
});

describe("ConsumerConsensusCard headline withhold", () => {
  it("renders withheld line when clamped", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConsumerConsensusCard, {
        consensus: withStatus(baseConsensus(), {
          headlineStatus: "withheld",
          headlineWithheldReasons: ["consensus_clamped"],
          consensusClamped: true,
          rawIntrinsicMean: 1000,
          intrinsicFairValue: 500,
          fairValue: 500,
        }),
        currency: "USD",
      }),
    );
    expect(html).toContain("Fair value withheld");
    expect(html).toContain("Models disagree too widely");
  });

  it("renders withheld line with coverage reason when one family", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConsumerConsensusCard, {
        consensus: withStatus(baseConsensus(), {
          headlineStatus: "withheld",
          headlineWithheldReasons: ["insufficient_intrinsic_families"],
          intrinsicFamilyCount: 1,
          intrinsicModelCount: 1,
          singleModelHeadline: true,
        }),
        currency: "USD",
      }),
    );
    expect(html).toContain("Fair value withheld");
    expect(html).toContain("Not enough independent models");
  });

  it("does not render withheld line when ok", () => {
    const html = renderToStaticMarkup(
      React.createElement(ConsumerConsensusCard, {
        consensus: baseConsensus(),
        currency: "USD",
      }),
    );
    expect(html).not.toContain("Fair value withheld");
  });
});
