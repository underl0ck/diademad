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
    expect(r.text).toMatch(/Models broadly agree around R\$\u00A0?32,00 to R\$\u00A0?34,00\./);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].families).toEqual(["Cash flow", "Earnings", "Multiples"]);
    expect(r.groups[0].low).toBe(32);
    expect(r.groups[0].high).toBe(34);
  });

  it("splits into two groups at the largest gap, higher group first", () => {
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
    // Higher-value group first.
    expect(r.groups[0].families).toEqual(["Multiples", "Dividend"]);
    expect(r.groups[0].low).toBe(50);
    expect(r.groups[0].high).toBe(52);
    expect(r.groups[1].families).toEqual(["Cash flow", "Earnings"]);
    expect(r.groups[1].low).toBe(30);
    expect(r.groups[1].high).toBe(31);
    expect(r.text).toBe("Multiples and Dividend: $50.00 to $52.00; Cash flow and Earnings: $30.00 to $31.00");
  });

  it("names each family when only 2 families exist", () => {
    const r = whyLine(
      { cash_flow: 30, earnings: null, multiple: 60, dividend: null, asset: null, market: null },
      "USD",
    )!;
    expect(r.groups).toHaveLength(2);
    expect(r.groups[0].families).toEqual(["Multiples"]);
    expect(r.groups[0].low).toBe(60);
    expect(r.groups[0].high).toBe(60);
    expect(r.groups[1].families).toEqual(["Cash flow"]);
    expect(r.groups[1].low).toBe(30);
    expect(r.groups[1].high).toBe(30);
    expect(r.text).toBe("Multiples: $60.00; Cash flow: $30.00");
  });

  it("prints one value when group min equals max", () => {
    const r = whyLine(
      { cash_flow: 30, earnings: null, multiple: 30, dividend: null, asset: null, market: null },
      "USD",
    )!;
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].low).toBe(30);
    expect(r.groups[0].high).toBe(30);
    expect(r.text).toBe("Models broadly agree around $30.00.");
  });

  it("handles ties (equal values)", () => {
    const r = whyLine(
      { cash_flow: 30, earnings: 30, multiple: 30, dividend: null, asset: null, market: null },
      "USD",
    )!;
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].families).toEqual(["Cash flow", "Earnings", "Multiples"]);
    expect(r.groups[0].low).toBe(30);
    expect(r.groups[0].high).toBe(30);
    expect(r.text).toBe("Models broadly agree around $30.00.");
  });

  it("handles a single family (broad agreement with itself)", () => {
    const r = whyLine(
      { cash_flow: 100, earnings: null, multiple: null, dividend: null, asset: null, market: null },
      "USD",
    )!;
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].families).toEqual(["Cash flow"]);
    expect(r.groups[0].low).toBe(100);
    expect(r.groups[0].high).toBe(100);
    expect(r.text).toBe("Models broadly agree around $100.00.");
  });

  it("formats BRL with comma decimal separator", () => {
    const r = whyLine(
      { cash_flow: 30, earnings: null, multiple: 34, dividend: null, asset: null, market: null },
      "BRL",
    )!;
    expect(r.text).toMatch(/Models broadly agree around R\$\u00A0?30,00 to R\$\u00A0?34,00\./);
  });

  it("lists families in canonical order within a group", () => {
    const r = whyLine(
      { cash_flow: 50, earnings: null, multiple: null, dividend: 45, asset: 48, market: null },
      "USD",
    )!;
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0].families).toEqual(["Cash flow", "Dividend", "Asset"]);
  });
});
