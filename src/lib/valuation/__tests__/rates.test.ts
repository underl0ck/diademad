import { describe, it, expect } from "vitest";
import { riskFreeRateForCurrency } from "../rates";

describe("risk free rate selection", () => {
  it("returns US 10Y treasury yield for USD", () => {
    expect(riskFreeRateForCurrency("USD")).toBe(0.042);
  });

  it("returns Brazil SELIC rate for BRL", () => {
    expect(riskFreeRateForCurrency("BRL")).toBe(0.07);
  });

  it("falls back to US yield for unknown currency", () => {
    expect(riskFreeRateForCurrency("EUR")).toBe(0.042);
    expect(riskFreeRateForCurrency("JPY")).toBe(0.042);
    expect(riskFreeRateForCurrency("")).toBe(0.042);
  });
});
