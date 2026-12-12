import { describe, expect, it } from "vitest";
import { mapYahooToFundamentals } from "./yahoo";

const makeAnnualRow = (date: string) => ({
  date,
  totalRevenue: 1000,
  freeCashFlow: 100,
  netIncome: 100,
  operatingIncome: 200,
  ebitda: 250,
  totalDebt: 100,
  cashAndEquivalents: 50,
  totalEquity: 400,
  operatingCashFlow: 120,
  capitalExpenditures: 10,
  commonDividendsPaid: -50,
  depreciationAmortization: 10,
  changeInWorkingCapital: 0,
  interestExpense: 5,
  taxProvision: 20,
  pretaxIncome: 120,
});

const annual = [
  makeAnnualRow("2023-12-31"),
  makeAnnualRow("2024-12-31"),
  makeAnnualRow("2025-12-31"),
];

const summary = (
  defaultKeyStatistics: Record<string, number>,
  sector = "Industrials",
) => ({
  price: {
    regularMarketPrice: 10,
    sharesOutstanding: 100,
    marketCap: 1000,
    currency: "BRL",
    shortName: "WEG",
  },
  defaultKeyStatistics: { trailingEps: 1, beta: 1, ...defaultKeyStatistics },
  financialData: {},
  summaryProfile: { sector },
});

describe("mapYahooToFundamentals dividends", () => {
  it("uses annual cash dividends per share when reported dividend fields are zero", () => {
    const fundamentals = mapYahooToFundamentals("WEGE3", summary({
      trailingAnnualDividendRate: 0,
      dividendRate: 0,
      dividendYield: 0,
      lastDividendValue: 0,
    }), annual);

    expect(fundamentals?.dividendPerShare).toBeCloseTo(0.5);
  });

  it("derives per-share dividends from dividend yield and current price", () => {
    const fundamentals = mapYahooToFundamentals("WEGE3", summary({
      trailingAnnualDividendRate: 0,
      dividendRate: 0,
      dividendYield: 0.025,
      lastDividendValue: 0,
    }), annual);

    expect(fundamentals?.dividendPerShare).toBeCloseTo(0.25);
  });

  it("normalizes Financial Services to Financials", () => {
    const fundamentals = mapYahooToFundamentals(
      "ROXO34",
      summary({}, "Financial Services"),
      annual,
    );

    expect(fundamentals?.sector).toBe("Financials");
  });
});
