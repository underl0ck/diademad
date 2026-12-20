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
});

describe("WhyLine component", () => {
  it("renders why line when 2+ families exist", () => {
    const html = renderToStaticMarkup(
      React.createElement(WhyLine, { familyMedians: medians, currency: "BRL" }),
    );
    expect(html).toContain("Models broadly agree around");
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
