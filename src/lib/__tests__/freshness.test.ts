import { describe, it, expect } from "vitest";
import { freshnessLine } from "../freshness";

describe("freshnessLine", () => {
  it("formats both dates when present", () => {
    const r = freshnessLine("2026-12-19", "2026-12-09");
    expect(r.priceDate).toBeTruthy();
    expect(r.riskFreeDate).toBeTruthy();
    expect(r.text).toContain("Price:");
    expect(r.text).toContain("Risk-free rate:");
    expect(r.text).toContain("·");
  });

  it("returns null text when both dates missing", () => {
    const r = freshnessLine(null, null);
    expect(r.priceDate).toBeNull();
    expect(r.riskFreeDate).toBeNull();
    expect(r.text).toBeNull();
  });

  it("tolerates missing asOf", () => {
    const r = freshnessLine(null, "2026-12-09");
    expect(r.priceDate).toBeNull();
    expect(r.riskFreeDate).toBeTruthy();
    expect(r.text).toContain("Risk-free rate:");
    expect(r.text).not.toContain("Price:");
  });

  it("tolerates missing riskFreeRateAsOf", () => {
    const r = freshnessLine("2026-12-19", null);
    expect(r.priceDate).toBeTruthy();
    expect(r.riskFreeDate).toBeNull();
    expect(r.text).toContain("Price:");
    expect(r.text).not.toContain("Risk-free rate:");
  });
});
