import { describe, it, expect, vi, afterEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { PriceSeries } from "../../lib/valuation/types";
import { PriceChart } from "../PriceChart";

const series: PriceSeries = {
  ticker: "WEGE3",
  asOf: "2026-01-08",
  source: "yahoo",
  points: [
    { date: "2026-01-02", open: 45, high: 45, low: 45, close: 45, volume: 0 },
    { date: "2026-01-03", open: 46, high: 46, low: 46, close: 46, volume: 0 },
    { date: "2026-01-04", open: 47, high: 47, low: 47, close: 47, volume: 0 },
    { date: "2026-01-05", open: 48, high: 48, low: 48, close: 48, volume: 0 },
    { date: "2026-01-06", open: 49, high: 49, low: 49, close: 49, volume: 0 },
    { date: "2026-01-07", open: 50, high: 50, low: 50, close: 50, volume: 0 },
    { date: "2026-01-08", open: 51, high: 51, low: 51, close: 51, volume: 0 },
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
        { date: "2026-01-02", intrinsicFairValue: 48, rawFamilyAverage: null, methodologyVersion: null },
        { date: "2026-01-03", intrinsicFairValue: 49, rawFamilyAverage: null, methodologyVersion: null },
        { date: "2026-01-04", intrinsicFairValue: 50, rawFamilyAverage: null, methodologyVersion: null },
        { date: "2026-01-05", intrinsicFairValue: 51, rawFamilyAverage: null, methodologyVersion: null },
        { date: "2026-01-06", intrinsicFairValue: 52, rawFamilyAverage: null, methodologyVersion: null },
        { date: "2026-01-07", intrinsicFairValue: 53, rawFamilyAverage: null, methodologyVersion: null },
        { date: "2026-01-08", intrinsicFairValue: 54, rawFamilyAverage: null, methodologyVersion: null },
      ],
      currency: "BRL",
    });
    expect(html).toContain("Fair value history");
  });
});
