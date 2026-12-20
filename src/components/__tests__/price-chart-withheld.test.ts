import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PriceSeries } from "../../lib/valuation/types";
import { PriceChart } from "../PriceChart";

const series: PriceSeries = {
  ticker: "WEGE3",
  currency: "BRL",
  points: [
    { date: "2026-01-02", close: 45 },
    { date: "2026-01-03", close: 46 },
    { date: "2026-01-04", close: 47 },
    { date: "2026-01-05", close: 48 },
    { date: "2026-01-06", close: 49 },
    { date: "2026-01-07", close: 50 },
    { date: "2026-01-08", close: 51 },
  ],
  fairValueHistory: [],
};

function renderChart(props: Parameters<typeof PriceChart>[0]) {
  // lightweight-charts uses DOM/canvas; renderToStaticMarkup only renders the shell.
  // We verify the component renders without crashing and emits the history caption only when history exists.
  const html = renderToStaticMarkup(React.createElement(PriceChart, props));
  return html;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("PriceChart withheld fair value", () => {
  it("renders without crashing when fairValue is null and history is empty", () => {
    const html = renderChart({
      series,
      fairValue: null,
      fairValueHistory: [],
      currency: "BRL",
    });
    expect(html).toContain("relative h-72 w-full");
    expect(html).not.toContain("Fair value history");
  });

  it("renders history caption when fairValueHistory has >= 7 points", () => {
    const html = renderChart({
      series,
      fairValue: 50,
      fairValueHistory: [
        { date: "2026-01-02", intrinsicFairValue: 48, rawFamilyAverage: null },
        { date: "2026-01-03", intrinsicFairValue: 49, rawFamilyAverage: null },
        { date: "2026-01-04", intrinsicFairValue: 50, rawFamilyAverage: null },
        { date: "2026-01-05", intrinsicFairValue: 51, rawFamilyAverage: null },
        { date: "2026-01-06", intrinsicFairValue: 52, rawFamilyAverage: null },
        { date: "2026-01-07", intrinsicFairValue: 53, rawFamilyAverage: null },
        { date: "2026-01-08", intrinsicFairValue: 54, rawFamilyAverage: null },
      ],
      currency: "BRL",
    });
    expect(html).toContain("Fair value history");
  });
});
