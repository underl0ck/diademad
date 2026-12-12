import { describe, expect, it } from "vitest";
import { ITUB_MOCK } from "../../src/lib/mock/fundamentals";
import { isBdrTicker, runTickerModels } from "./valuation";

describe("BDR valuation models", () => {
  it("uses only P/E, P/B, and analyst consensus for BDRs", () => {
    const fundamentals = { ...ITUB_MOCK, ticker: "ROXO34" };

    expect(runTickerModels("ROXO34", fundamentals).map((result) => result.modelId)).toEqual([
      "pe",
      "pb",
      "analyst_consensus",
    ]);
  });

  it("detects BDR suffixes with or without the Yahoo exchange suffix", () => {
    expect(isBdrTicker("ROXO34")).toBe(true);
    expect(isBdrTicker("ROXO34.SA")).toBe(true);
    expect(isBdrTicker("ROXO31")).toBe(false);
  });
});
