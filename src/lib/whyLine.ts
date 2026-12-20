export type FamilyMedianValue = { family: string; value: number };

export type WhyLineResult = {
  text: string;
  groups: Array<{ families: string[]; low: number; high: number }>;
};

type ModelCategory =
  | "cash_flow" | "earnings" | "multiple" | "dividend" | "asset" | "market";

const FAMILY_LABELS: Record<ModelCategory, string> = {
  cash_flow: "Cash flow",
  earnings: "Earnings",
  multiple: "Multiple",
  dividend: "Dividend",
  asset: "Asset",
  market: "Analyst target",
};

const INTRINSIC_FAMILIES: ModelCategory[] = [
  "cash_flow",
  "earnings",
  "multiple",
  "dividend",
  "asset",
];

// When max/min <= this ratio, the family medians broadly agree.
const BROAD_AGREEMENT_RATIO = 1.25;

function fmtCurrencyValue(value: number, currency: string): string {
  const code = currency.trim().toUpperCase();
  return new Intl.NumberFormat(code === "BRL" ? "pt-BR" : "en-US", {
    style: "currency",
    currency: code,
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(value);
}

function familyLabel(family: ModelCategory): string {
  return FAMILY_LABELS[family];
}

function rangeText(low: number, high: number, currency: string): string {
  return `${fmtCurrencyValue(low, currency)} to ${fmtCurrencyValue(high, currency)}`;
}

export function whyLine(
  familyMedians: Record<string, number | null>,
  currency: string,
): WhyLineResult | null {
  const entries: Array<{ family: ModelCategory; value: number }> = [];

  for (const family of INTRINSIC_FAMILIES) {
    const value = familyMedians[family];
    if (typeof value === "number" && value > 0) {
      entries.push({ family, value });
    }
  }

  if (entries.length === 0) return null;

  entries.sort((a, b) => a.value - b.value);

  const min = entries[0].value;
  const max = entries[entries.length - 1].value;

  const groups: Array<{ families: string[]; low: number; high: number }> = [];

  if (max / min <= BROAD_AGREEMENT_RATIO) {
    groups.push({
      families: entries.map((e) => familyLabel(e.family)),
      low: min,
      high: max,
    });
  } else {
    // Split at the largest gap between consecutive sorted values.
    let largestGap = 0;
    let splitIndex = 1;
    for (let i = 1; i < entries.length; i++) {
      const gap = entries[i].value - entries[i - 1].value;
      if (gap > largestGap) {
        largestGap = gap;
        splitIndex = i;
      }
    }

    const lower = entries.slice(0, splitIndex);
    const upper = entries.slice(splitIndex);

    groups.push({
      families: lower.map((e) => familyLabel(e.family)),
      low: lower[0].value,
      high: lower[lower.length - 1].value,
    });
    groups.push({
      families: upper.map((e) => familyLabel(e.family)),
      low: upper[0].value,
      high: upper[upper.length - 1].value,
    });
  }

  const parts = groups.map((g) => {
    const names = g.families.join(g.families.length === 1 ? "" : " and ");
    return `${names}: ${rangeText(g.low, g.high, currency)}`;
  });

  let text: string;
  if (groups.length === 1) {
    text = `Models broadly agree around ${rangeText(min, max, currency)}.`;
  } else {
    text = `${parts[0]}. ${parts[1]}.`;
  }

  return { text, groups };
}
