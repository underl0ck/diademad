import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import { RangeBar } from "../RangeBar";
import { WhyLine } from "../WhyLine";
import { rangeBarGeometry } from "../../lib/rangeBar";

const medians = {
  cash_flow: 30,
  earnings: 32,
  multiple: 34,
  dividend: null,
  asset: null,
  market: null,
};

describe("RangeBar component", () => {
  it("renders range bar when headline ok with 2+ families", () => {
    const geometry = rangeBarGeometry(medians, 32, 100, "BRL")!;
    const html = renderToStaticMarkup(
      React.createElement(RangeBar, { geometry, currency: "BRL" }),
    );
    expect(html).toContain("R$");
    expect(html).toContain("Family medians range from");
    expect(html).toContain("Intrinsic fair value is");
    expect(html).toContain("Current market price is");
  });

  it("renders neutral colors only (no red/green)", () => {
    const geometry = rangeBarGeometry(medians, 32, 100, "BRL")!;
    const html = renderToStaticMarkup(
      React.createElement(RangeBar, { geometry, currency: "BRL" }),
    );
    expect(html).not.toContain("text-bull");
    expect(html).not.toContain("text-bear");
    expect(html).not.toContain("text-red");
    expect(html).not.toContain("text-green");
  });

  it("renders fair value marker neutral gray under Low agreement", () => {
    const geometry = rangeBarGeometry(medians, 32, 100, "BRL")!;
    const html = renderToStaticMarkup(
      React.createElement(RangeBar, { geometry, currency: "BRL", modelAgreement: "Low" }),
    );
    expect(html).toContain("bg-gray-400");
    expect(html).not.toContain("bg-green-500");
  });

  it("renders fair value marker green under High agreement", () => {
    const geometry = rangeBarGeometry(medians, 32, 100, "BRL")!;
    const html = renderToStaticMarkup(
      React.createElement(RangeBar, { geometry, currency: "BRL", modelAgreement: "High" }),
    );
    expect(html).toContain("bg-green-500");
    expect(html).not.toContain("bg-gray-400");
  });

  it("renders price marker blue regardless of agreement", () => {
    const geometry = rangeBarGeometry(medians, 32, 100, "BRL")!;
    const html = renderToStaticMarkup(
      React.createElement(RangeBar, { geometry, currency: "BRL", modelAgreement: "Low" }),
    );
    expect(html).toContain("bg-blue-500");
  });

  it("renders fair value marker as a circle and price marker as a thin line with circle", () => {
    const geometry = rangeBarGeometry(medians, 32, 100, "BRL")!;
    const html = renderToStaticMarkup(
      React.createElement(RangeBar, { geometry, currency: "BRL", modelAgreement: "High" }),
    );
    // Fair value marker: circle (rounded-full, w-2).
    expect(html).toContain("rounded-full");
    // Price marker: thin full-height line (w-0.5).
    expect(html).toContain("w-0.5");
    expect(html).toContain("bg-blue-500");
  });

  it("renders legend with Fair value and Price swatches", () => {
    const geometry = rangeBarGeometry(medians, 32, 100, "BRL")!;
    const html = renderToStaticMarkup(
      React.createElement(RangeBar, { geometry, currency: "BRL", modelAgreement: "High" }),
    );
    expect(html).toContain("Fair value");
    expect(html).toContain("Price");
  });

  it("renders both markers when they are close together (GRND3 case)", () => {
    // GRND3: fair value ~3.20, price ~3.49, range 1.77-5.47 -> markers ~5% apart.
    const geometry = rangeBarGeometry(
      { cash_flow: 3.04, earnings: 2.51, multiple: 5.47, dividend: 1.77, asset: null, market: null },
      3.20,
      3.49,
      "BRL",
    )!;
    const html = renderToStaticMarkup(
      React.createElement(RangeBar, { geometry, currency: "BRL", modelAgreement: "Low" }),
    );
    expect(html).toContain("Fair value");
    expect(html).toContain("Price");
    expect(html).toContain("bg-gray-400"); // fair value neutral under Low
    expect(html).toContain("bg-blue-500"); // price blue
  });
});

describe("WhyLine component", () => {
  it("renders why line groups on separate lines when 2+ families exist", () => {
    const html = renderToStaticMarkup(
      React.createElement(WhyLine, { familyMedians: medians, currency: "BRL" }),
    );
    expect(html).toMatch(/Cash flow, Earnings and Multiples: R\$\u00A0?30,00 to R\$\u00A0?34,00/);
  });

  it("renders nothing when fewer than 2 families", () => {
    const html = renderToStaticMarkup(
      React.createElement(WhyLine, {
        familyMedians: { cash_flow: 30, earnings: null, multiple: null, dividend: null, asset: null, market: null },
        currency: "BRL",
      }),
    );
    expect(html).toBe("");
  });
});
