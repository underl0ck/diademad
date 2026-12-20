import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import {
  DATA_QUALITY_HIGH_RATIO,
  DATA_QUALITY_MEDIUM_RATIO,
  MODEL_AGREEMENT_HIGH_SPREAD,
  MODEL_AGREEMENT_MEDIUM_SPREAD,
} from "../../lib/valuation/consensus";

vi.mock("react-router-dom", () => ({
  Link: ({ children, to }: { children: React.ReactNode; to?: string }) =>
    React.createElement("a", { href: to }, children),
  useParams: () => ({}),
}));

const isPro = vi.hoisted(() => ({ value: false }));

vi.mock("../../lib/app-mode", () => ({
  AppModeProvider: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  useAppMode: () => ({
    isPro: isPro.value,
    setMode: () => {},
    mode: isPro.value ? "pro" : "consumer",
  }),
}));

import MethodologyPage from "../MethodologyPage";

beforeEach(() => {
  isPro.value = false;
});

function render(pro: boolean): string {
  isPro.value = pro;
  return renderToStaticMarkup(React.createElement(MethodologyPage));
}

describe("MethodologyPage text matches consensus constants", () => {
  it("Data Quality text states the correct thresholds and basis", () => {
    const html = render(true);
    const highPct = Math.round(DATA_QUALITY_HIGH_RATIO * 100);
    const medPct = Math.round(DATA_QUALITY_MEDIUM_RATIO * 100);
    expect(html).toContain(`more than ${highPct}% have inputs`);
    expect(html).toContain(`above ${medPct}%`);
    expect(html).toContain(`${medPct}% or below`);
    expect(html).toContain("intrinsic models (ok and N/A)");
  });

  it("Model Agreement text states the correct thresholds and basis", () => {
    const html = render(true);
    expect(html).toContain(`below ${MODEL_AGREEMENT_HIGH_SPREAD}×`);
    expect(html).toContain(`below ${MODEL_AGREEMENT_MEDIUM_SPREAD}×`);
    expect(html).toContain(`${MODEL_AGREEMENT_MEDIUM_SPREAD}× or above`);
    expect(html).toContain("not family medians");
  });

  it("renders without duplicated sections in Pro mode", () => {
    const html = render(true);
    const headings = html.match(/<h2[^>]*>([^<]+)<\/h2>/g) ?? [];
    const unique = new Set(headings);
    expect([...unique].length).toBe(headings.length);
  });

  it("consumer mode renders the core sections", () => {
    const html = render(false);
    expect(html).toContain("How fair value is calculated");
    expect(html).toContain("Discount Rates and Macro Assumptions");
    expect(html).toContain("What Fair Value Means");
    expect(html).not.toContain("The Two-Stage Consensus");
  });

  it("pro mode renders the consensus sections", () => {
    const html = render(true);
    expect(html).toContain("The Two-Stage Consensus");
    expect(html).toContain("Data Quality, Model Agreement, Valuation Uncertainty");
    expect(html).toContain("What We Exclude and Why");
    expect(html).toContain("Data Normalization");
    expect(html).toContain("Model Inputs and Assumptions");
    expect(html).toContain("What We Don&#x27;t Do");
  });
});
