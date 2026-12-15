export const SHARE_COUNT_TOLERANCE = 0.05;

export interface ShareReconciliation {
  sharesOutstanding: number;
  originalSharesOutstanding: number;
  marketCap: number;
  impliedShares: number | null;
  reconciled: boolean;
  warning: "share_count_reconciled" | null;
  percentChange: number | null;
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
      originalSharesOutstanding: sharesOutstanding,
      marketCap,
      impliedShares,
      reconciled: false,
      warning: null,
      percentChange: null,
    };
  }

  const mismatch = Math.abs(price * sharesOutstanding - marketCap) / marketCap;
  if (mismatch > SHARE_COUNT_TOLERANCE) {
    return {
      sharesOutstanding: impliedShares,
      originalSharesOutstanding: sharesOutstanding,
      marketCap,
      impliedShares,
      reconciled: true,
      warning: "share_count_reconciled",
      percentChange: ((impliedShares - sharesOutstanding) / sharesOutstanding) * 100,
    };
  }

  return {
    sharesOutstanding,
    originalSharesOutstanding: sharesOutstanding,
    marketCap,
    impliedShares,
    reconciled: false,
    warning: null,
    percentChange: null,
  };
}
