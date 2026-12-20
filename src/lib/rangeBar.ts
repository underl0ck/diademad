export type FamilyMedian = { family: ModelCategory; value: number };

export type RangeBarGeometry = {
  min: number;
  max: number;
  axisMin: number;
  axisMax: number;
  width: number;
  position: (value: number) => number;
  ticks: Array<{ family: string; value: number; position: number }>;
  fairValue: number | null;
  fairValuePosition: number | null;
  price: number | null;
  pricePosition: number | null;
  labels: {
    low: string;
    high: string;
    fairValue: string | null;
    price: string | null;
  };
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

// When the price lies outside the family-median range, extend the axis by
// this fraction of the range so the price marker stays visible.
const AXIS_EXTENSION = 0.25;

// Additional margin (fraction of range) applied when the price is outside
// the family-median range, so the price marker is never drawn off the bar.
const PRICE_MARGIN = 0.10;

// Additional margin (fraction of range) applied when the price is outside
// the family-median range, so the price marker is never drawn off the bar.
const PRICE_MARGIN = 0.10;

function fmtCurrencyValue(value: number, currency: string): string {
  const code = currency.trim().toUpperCase();
  return new Intl.NumberFormat(code === "BRL" ? "pt-BR" : "en-US", {
    style: "currency",
    currency: code,
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(value);
}

export function rangeBarGeometry(
  familyMedians: Record<string, number | null>,
  fairValue: number | null,
  price: number | null,
  currency: string,
): RangeBarGeometry | null {
  const ticks: Array<{ family: string; value: number; position: number }> = [];
  const values: number[] = [];

  for (const family of INTRINSIC_FAMILIES) {
    const value = familyMedians[family];
    if (typeof value === "number" && value > 0) {
      values.push(value);
      ticks.push({
        family: FAMILY_LABELS[family],
        value,
        position: 0, // filled in after axis is known
      });
    }
  }

  if (values.length < 2) return null;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min;
  let axisMin = min - range * AXIS_EXTENSION;
  let axisMax = max + range * AXIS_EXTENSION;

  // Ensure the price marker stays visible: if the price lies outside the
  // axis, extend the axis to include it with a visible margin.
  if (price != null && price > 0) {
    const margin = range * PRICE_MARGIN;
    if (price < axisMin) axisMin = price - margin;
    if (price > axisMax) axisMax = price + margin;
  }

  const width = axisMax - axisMin;

  const position = (value: number) => (value - axisMin) / width;

  ticks.forEach((tick) => {
    tick.position = position(tick.value);
  });

  const fairValuePosition =
    fairValue != null && fairValue > 0 ? position(fairValue) : null;
  const pricePosition = price != null && price > 0 ? position(price) : null;

  return {
    min,
    max,
    axisMin,
    axisMax,
    width,
    position,
    ticks,
    fairValue: fairValue != null && fairValue > 0 ? fairValue : null,
    fairValuePosition,
    price: price != null && price > 0 ? price : null,
    pricePosition,
    labels: {
      low: fmtCurrencyValue(min, currency),
      high: fmtCurrencyValue(max, currency),
      fairValue:
        fairValue != null && fairValue > 0 ? fmtCurrencyValue(fairValue, currency) : null,
      price: price != null && price > 0 ? fmtCurrencyValue(price, currency) : null,
    },
  };
}
