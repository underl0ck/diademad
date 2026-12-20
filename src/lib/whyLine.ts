export type FamilyMedianValue = { family: string; value: number };

export type WhyLineResult = {
  text: string;
  groups: Array<{ families: string[]; low: number; high: number }>;
};

type ModelCategory =
  | "cash_flow" | "earnings" | "multiple" | "dividend" | "asset" | "market";

// Canonical display order for family names within a group.
const CANONICAL_ORDER: ModelCategory[] = [
  "cash_flow",
  "earnings",
  "multiple",
  "dividend",
  "asset",
];

const FAMILY_LABELS: Record<ModelCategory, string> = {
  cash_flow: "Cash flow",
  earnings: "Earnings",
  multiple: "Multiples",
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

// Sort families by canonical order, not by value.
function canonicalOrder(families: ModelCategory[]): ModelCategory[] {
  return [...families].sort((a, b) => CANONICAL_ORDER.indexOf(a) - CANONICAL_ORDER.indexOf(b));
}

function joinFamilies(families: string[]): string {
  if (families.length === 1) return families[0];
  if (families.length === 2) return `${families[0]} and ${families[1]}`;
  return `${families.slice(0, -1).join(", ")} and ${families[families.length - 1]}`;
}

export { joinFamilies };

function rangeText(low: number, high: number, currency: string): string {
  // A group whose min equals max (or rounds to the same displayed value)
  // prints ONE value, not a range.
  const lowText = fmtCurrencyValue(low, currency);
  const highText = fmtCurrencyValue(high, currency);
  if (lowText === highText) return lowText;
  return `${lowText} to ${highText}`;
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
      families: canonicalOrder(entries.map((e) => e.family)).map((f) =>
        familyLabel(f),
      ),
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
      families: canonicalOrder(lower.map((e) => e.family)).map((f) =>
        familyLabel(f),
      ),
      low: lower[0].value,
      high: lower[lower.length - 1].value,
    });
    groups.push({
      families: canonicalOrder(upper.map((e) => e.family)).map((f) =>
        familyLabel(f),
      ),
      low: upper[0].value,
      high: upper[upper.length - 1].value,
    });
  }

  // Higher-value group first.
  groups.sort((a, b) => b.low - a.low);

  const parts = groups.map((g) => {
    const names = joinFamilies(g.families);
    return `${names}: ${rangeText(g.low, g.high, currency)}`;
  });

  let text: string;
  if (groups.length === 1) {
    text = `Models broadly agree around ${rangeText(min, max, currency)}.`;
  } else {
    text = parts.join("; ");
  }

  return { text, groups };
}
