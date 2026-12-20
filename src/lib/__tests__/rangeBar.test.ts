import { describe, it, expect } from "vitest";
import { rangeBarGeometry } from "../rangeBar";

const medians = {
  cash_flow: 30,
  earnings: 32,
  multiple: 34,
  dividend: null,
  asset: null,
  market: 40,
};

describe("rangeBarGeometry", () => {
  it("returns null when fewer than 2 intrinsic families have values", () => {
    const g = rangeBarGeometry(
      { cash_flow: 30, earnings: null, multiple: null, dividend: null, asset: null, market: null },
      30,
      100,
      "BRL",
    );
    expect(g).toBeNull();
  });

  it("computes geometry when price is inside the range", () => {
    const g = rangeBarGeometry(medians, 32, 32, "BRL")!;
    expect(g.min).toBe(30);
    expect(g.max).toBe(34);
    expect(g.axisMin).toBe(30 - 4 * 0.25); // 29
    expect(g.axisMax).toBe(34 + 4 * 0.25); // 35
    expect(g.position(32)).toBeCloseTo(0.5, 2);
    expect(g.fairValuePosition).toBeCloseTo(0.5, 2);
    expect(g.pricePosition).toBeCloseTo(0.5, 2);
    expect(g.ticks).toHaveLength(3);
  });

  it("extends axis when price is above the range and keeps price marker visible", () => {
    const g = rangeBarGeometry(medians, 32, 100, "BRL")!;
    expect(g.pricePosition).toBeLessThanOrEqual(1);
    expect(g.pricePosition).toBeGreaterThan(0);
    expect(g.axisMax).toBeGreaterThanOrEqual(100);
    expect(g.labels.price).toMatch(/R\$.*100,00/);
  });

  it("extends axis when price is below the range and keeps price marker visible", () => {
    const g = rangeBarGeometry(medians, 32, 5, "USD")!;
    expect(g.pricePosition).toBeGreaterThanOrEqual(0);
    expect(g.pricePosition).toBeLessThanOrEqual(1);
    expect(g.axisMin).toBeLessThanOrEqual(5);
    expect(g.labels.price).toBe("$5.00");
  });

  it("handles null fair value and price", () => {
    const g = rangeBarGeometry(medians, null, null, "USD")!;
    expect(g.fairValue).toBeNull();
    expect(g.fairValuePosition).toBeNull();
    expect(g.price).toBeNull();
    expect(g.pricePosition).toBeNull();
    expect(g.labels.fairValue).toBeNull();
    expect(g.labels.price).toBeNull();
  });

  it("uses only intrinsic families (excludes market)", () => {
    const g = rangeBarGeometry(
      { cash_flow: 30, earnings: null, multiple: null, dividend: null, asset: null, market: 100 },
      30,
      30,
      "USD",
    );
    expect(g).toBeNull(); // only 1 intrinsic family
  });

  it("formats BRL with comma decimal separator", () => {
    const g = rangeBarGeometry(medians, 32, 32, "BRL")!;
    expect(g.labels.low).toMatch(/R\$\s*30,00/);
    expect(g.labels.high).toMatch(/R\$\s*34,00/);
  });
});
