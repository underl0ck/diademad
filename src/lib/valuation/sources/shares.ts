export const SHARE_COUNT_TOLERANCE = 0.15;

export interface ShareReconciliation {
  sharesOutstanding: number;
  marketCap: number;
  impliedShares: number | null;
  reconciled: boolean;
  warning: "share_count_reconciled" | null;
}

export function reconcileShareCount(
  price: number,
  sharesOutstanding: number,
  marketCap: number,
): ShareReconciliation {
  const impliedShares = price > 0 && marketCap > 0 ? marketCap / price : null;

  if (
    impliedShares == null ||
    !Number.isFinite(impliedShares) ||
    impliedShares <= 0 ||
    sharesOutstanding <= 0
  ) {
    return {
      sharesOutstanding,
      marketCap,
      impliedShares,
      reconciled: false,
      warning: null,
    };
  }

  const mismatch = Math.abs(price * sharesOutstanding - marketCap) / marketCap;
  if (mismatch > SHARE_COUNT_TOLERANCE) {
    return {
      sharesOutstanding: impliedShares,
      marketCap,
      impliedShares,
      reconciled: true,
      warning: "share_count_reconciled",
    };
  }

  return {
    sharesOutstanding,
    marketCap,
    impliedShares,
    reconciled: false,
    warning: null,
  };
}
