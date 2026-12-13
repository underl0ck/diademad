import { describe, expect, it } from "vitest";
import { ITUB_MOCK } from "../../src/lib/mock/fundamentals";
import { isBdrTicker, runTickerModels } from "./valuation";

describe("BDR valuation models", () => {
  it("uses only P/E, P/B, and analyst consensus for BDRs", () => {
    const fundamentals = { ...ITUB_MOCK, ticker: "ROXO34" };

    const results = runTickerModels("ROXO34", { ...fundamentals, peers: [] });
    expect(results.map((result) => result.modelId)).toEqual([
      "pe",
      "pb",
      "analyst_consensus",
    ]);
    const pe = results.find((result) => result.modelId === "pe");
    expect(pe?.status).toBe("n/a");
    if (pe?.status === "n/a") expect(pe.reasonCategory).toBe("missing_peers");
  });

  it("detects BDR suffixes with or without the Yahoo exchange suffix", () => {
    expect(isBdrTicker("ROXO34")).toBe(true);
    expect(isBdrTicker("ROXO34.SA")).toBe(true);
    expect(isBdrTicker("ROXO31")).toBe(false);
  });
});
