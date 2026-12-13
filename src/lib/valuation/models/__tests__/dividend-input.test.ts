import { describe, it, expect } from "vitest";
import { normalizeDividendInput } from "../dividend-input";
import type { Fundamentals } from "../../types";
import { ITUB_MOCK } from "../../../mock/fundamentals";

function makeFundamentals(overrides: Partial<Fundamentals>): Fundamentals {
  return { ...ITUB_MOCK, ...overrides };
}

describe("dividend normalization", () => {
  it("caps dividend at EPS when payout > 100% and EPS > 0", () => {
    const f = makeFundamentals({
      dividendPerShare: 8.94,
      epsTTM: 4.23,
      payoutRatio: 2.11,
    });

    const result = normalizeDividendInput(f);

    expect(result.dividendPerShare).toBe(4.23);
    expect(result.assumptions).toEqual(["dividend_normalized_for_sustainability"]);
  });

  it("does not cap dividend when payout > 100% but EPS is exactly 0", () => {
    const f = makeFundamentals({
      dividendPerShare: 8.94,
      epsTTM: 0,
      payoutRatio: 2.11,
    });

    const result = normalizeDividendInput(f);

    expect(result.dividendPerShare).toBe(8.94);
    expect(result.assumptions).toEqual([]);
  });

  it("does not cap dividend when payout > 100% but EPS is negative", () => {
    const f = makeFundamentals({
      dividendPerShare: 8.94,
      epsTTM: -0.44,
      payoutRatio: 2.11,
    });

    const result = normalizeDividendInput(f);

    expect(result.dividendPerShare).toBe(8.94);
    expect(result.assumptions).toEqual([]);
  });

  it("leaves dividend unchanged when payout <= 100%", () => {
    const f = makeFundamentals({
      dividendPerShare: 0.42,
      epsTTM: 0.80,
      payoutRatio: 0.52,
    });

    const result = normalizeDividendInput(f);

    expect(result.dividendPerShare).toBe(0.42);
    expect(result.assumptions).toEqual([]);
  });
});
