import { describe, it, expect } from "vitest";
import { whyLine } from "../whyLine";

const medians = {
  cash_flow: 32,
  earnings: 33,
  multiple: 34,
  dividend: null,
  asset: null,
  market: 40,
};

describe("whyLine", () => {
  it("returns null when no intrinsic family medians exist", () => {
    const r = whyLine(
      { cash_flow: null, earnings: null, multiple: null, dividend: null, asset: null, market: null },
      "BRL",
    );
    expect(r).toBeNull();
  });

  it("reports broad agreement when max/min <= 1.25", () => {
    const r = whyLine(medians, "BRL")!;
    expect(r.text).toContain("Models broadly agree around");
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].families).toEqual(["Cash flow", "Earnings", "Multiple"]);
    expect(r.groups[0].low).toBe(32);
    expect(r.groups[0].high).toBe(34);
  });

  it("splits into two groups at the largest gap", () => {
    const r = whyLine(
      {
        cash_flow: 30,
        earnings: 31,
        multiple: 50,
        dividend: 52,
        asset: null,
        market: null,
      },
      "USD",
    )!;
    expect(r.groups).toHaveLength(2);
    expect(r.groups[0].families).toEqual(["Cash flow", "Earnings"]);
    expect(r.groups[0].low).toBe(30);
    expect(r.groups[0].high).toBe(31);
    expect(r.groups[1].families).toEqual(["Multiple", "Dividend"]);
    expect(r.groups[1].low).toBe(50);
    expect(r.groups[1].high).toBe(52);
    expect(r.text).toContain("Cash flow and Earnings:");
    expect(r.text).toContain("Multiple and Dividend:");
  });

  it("names each family when only 2 families exist", () => {
    const r = whyLine(
      { cash_flow: 30, earnings: null, multiple: 60, dividend: null, asset: null, market: null },
      "USD",
    )!;
    expect(r.groups).toHaveLength(2);
    expect(r.groups[0].families).toEqual(["Cash flow"]);
    expect(r.groups[1].families).toEqual(["Multiple"]);
  });

  it("handles ties (equal values)", () => {
    const r = whyLine(
      { cash_flow: 30, earnings: 30, multiple: 30, dividend: null, asset: null, market: null },
      "USD",
    )!;
    expect(r.groups).toHaveLength(1);
    expect(r.text).toContain("Models broadly agree around");
  });

  it("handles a single family (broad agreement with itself)", () => {
    const r = whyLine(
      { cash_flow: 100, earnings: null, multiple: null, dividend: null, asset: null, market: null },
      "USD",
    )!;
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].families).toEqual(["Cash flow"]);
    expect(r.text).toContain("Models broadly agree around");
  });

  it("formats BRL with comma decimal separator", () => {
    const r = whyLine(
      { cash_flow: 30, earnings: null, multiple: 34, dividend: null, asset: null, market: null },
      "BRL",
    )!;
    expect(r.text).toMatch(/R\$\s*30,00/);
    expect(r.text).toMatch(/R\$\s*34,00/);
  });
});
