import { describe, it, expect } from "vitest";
import { reconcileShareCount } from "../shares";

describe("share count reconciliation", () => {
  it("does not reconcile when price * shares matches market cap within 5%", () => {
    const price = 10;
    const shares = 100;
    const marketCap = 1000;

    const result = reconcileShareCount(price, shares, marketCap);

    expect(result.reconciled).toBe(false);
    expect(result.warning).toBeNull();
    expect(result.sharesOutstanding).toBe(100);
  });

  it("reconciles when mismatch exceeds 5% (PETR4 case)", () => {
    const price = 38.79;
    const shares = 1_000_000_000;
    const marketCap = 35_000_000_000; // implied shares ~902M, ~9.9% mismatch

    const result = reconcileShareCount(price, shares, marketCap);

    expect(result.reconciled).toBe(true);
    expect(result.warning).toBe("share_count_reconciled");
    expect(result.sharesOutstanding).toBeCloseTo(marketCap / price, 5);
  });

  it("returns original shares when price is 0", () => {
    const result = reconcileShareCount(0, 100, 1000);

    expect(result.reconciled).toBe(false);
    expect(result.warning).toBeNull();
    expect(result.sharesOutstanding).toBe(100);
    expect(result.impliedShares).toBeNull();
  });

  it("returns original shares when price is null-like (NaN)", () => {
    const result = reconcileShareCount(NaN as unknown as number, 100, 1000);

    expect(result.reconciled).toBe(false);
    expect(result.sharesOutstanding).toBe(100);
    expect(result.impliedShares).toBeNull();
  });

  it("exposes original/adjusted share counts and percent change when reconciles", () => {
    const price = 38.79;
    const original = 1_000_000_000;
    const marketCap = 35_000_000_000;

    const result = reconcileShareCount(price, original, marketCap);

    expect(result.originalSharesOutstanding).toBe(original);
    expect(result.sharesOutstanding).toBeCloseTo(marketCap / price, 5);
    expect(result.percentChange).toBeCloseTo(
      ((marketCap / price - original) / original) * 100,
      5,
    );
  });

  it("reports null percent change when no reconciliation occurs", () => {
    const result = reconcileShareCount(10, 100, 1000);

    expect(result.originalSharesOutstanding).toBe(100);
    expect(result.percentChange).toBeNull();
  });
});
