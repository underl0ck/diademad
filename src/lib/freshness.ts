export type FreshnessLine = {
  priceDate: string | null;
  riskFreeDate: string | null;
  text: string | null;
};

function fmtDate(value: string | null): string | null {
  if (!value) return null;
  const parsed = new Date(`${value}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString(undefined, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function freshnessLine(
  asOf: string | null,
  riskFreeRateAsOf: string | null,
): FreshnessLine {
  const priceDate = fmtDate(asOf);
  const riskFreeDate = fmtDate(riskFreeRateAsOf);

  const parts: string[] = [];
  if (priceDate) parts.push(`Price: ${priceDate}`);
  if (riskFreeDate) parts.push(`Risk-free rate: ${riskFreeDate}`);

  return {
    priceDate,
    riskFreeDate,
    text: parts.length > 0 ? parts.join(" · ") : null,
  };
}
