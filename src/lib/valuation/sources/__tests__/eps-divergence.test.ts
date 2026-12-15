import { describe, expect, it } from "vitest";
import { mapBrapiToFundamentals } from "../brapi";
import {
  EPS_TTM_DIVERGENCE_MAX,
  EPS_TTM_DIVERGENCE_MIN,
  epsDivergenceCheck,
} from "../eps-divergence";
import { mapYahooToFundamentals } from "../yahoo";

const annual = [
  {
    date: "2023-12-31",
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
  },
  {
    date: "2024-12-31",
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
  },
  {
    date: "2025-12-31",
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
  },
];

function yahooSummary(trailingEps: number, netIncomeToCommon: number) {
  return {
    price: {
      regularMarketPrice: 10,
      sharesOutstanding: 100,
      marketCap: 1000,
      currency: "USD",
      shortName: "Test",
      longName: "Test Co",
    },
    defaultKeyStatistics: {
      trailingEps,
      netIncomeToCommon,
      beta: 1,
    },
    financialData: {
      totalRevenue: 1000,
      ebitda: 100,
      freeCashflow: 100,
      operatingCashflow: 150,
      totalDebt: 100,
      totalCash: 50,
    },
    summaryProfile: { sector: "Industrials", industry: "Manufacturing" },
  };
}

function brapiResponse(trailingEps: number) {
  return {
    regularMarketPrice: 10,
    marketCap: 1000,
    sector: "Industrials",
    longName: "Test Co",
    defaultKeyStatistics: {
      sharesOutstanding: 100,
      netIncomeToCommon: 50,
      trailingEps,
      priceToBook: 5,
    },
    financialData: {
      totalRevenue: 1000,
      ebitda: 100,
      totalDebt: 100,
      totalCash: 50,
      freeCashflow: 100,
      operatingCashflow: 150,
    },
    incomeStatementHistory: [{ operatingIncome: 100, netIncome: 50 }],
    balanceSheetHistory: [{ totalStockholderEquity: 200 }],
    cashflowHistory: [{ freeCashFlow: 100 }],
  };
}

describe("epsTTM divergence check", () => {
  it("returns no divergence inside the threshold range", () => {
    expect(epsDivergenceCheck(EPS_TTM_DIVERGENCE_MIN, 1, 1)).toBeNull();
    expect(epsDivergenceCheck(EPS_TTM_DIVERGENCE_MAX, 1, 1)).toBeNull();
  });

  it("returns a warning just outside the threshold range", () => {
    expect(epsDivergenceCheck(0.699, 1, 1)?.ratio).toBeCloseTo(0.699, 5);
    expect(epsDivergenceCheck(1.301, 1, 1)?.ratio).toBeCloseTo(1.301, 5);
  });

  it("maps Yahoo eps divergence without changing epsTTM", () => {
    const fundamentals = mapYahooToFundamentals(
      "TEST",
      yahooSummary(1, 300),
      annual,
    );

    expect(fundamentals?.epsTTM).toBe(1);
    expect(fundamentals?.epsDivergence?.ratio).toBeCloseTo(0.3333, 4);
    expect(fundamentals?.dataWarnings).toContain("eps_ttm_divergent");
  });

  it("does not warn Yahoo when epsTTM matches implied EPS", () => {
    const fundamentals = mapYahooToFundamentals(
      "TEST",
      yahooSummary(3, 300),
      annual,
    );

    expect(fundamentals?.epsTTM).toBe(3);
    expect(fundamentals?.epsDivergence).toBeUndefined();
    expect(fundamentals?.dataWarnings?.includes("eps_ttm_divergent") ?? false).toBe(false);
  });

  it("maps brapi eps divergence and leaves epsTTM unchanged", () => {
    const fundamentals = mapBrapiToFundamentals("TEST", brapiResponse(1.72));

    expect(fundamentals.epsTTM).toBe(1.72);
    expect(fundamentals.epsDivergence?.ratio).toBeCloseTo(3.44, 4);
    expect(fundamentals.dataWarnings).toContain("eps_ttm_divergent");
  });

  it("does not warn brapi when epsTTM matches implied EPS", () => {
    const fundamentals = mapBrapiToFundamentals("TEST", brapiResponse(0.5));

    expect(fundamentals.epsTTM).toBe(0.5);
    expect(fundamentals.epsDivergence).toBeUndefined();
    expect(fundamentals.dataWarnings?.includes("eps_ttm_divergent") ?? false).toBe(false);
  });
});
