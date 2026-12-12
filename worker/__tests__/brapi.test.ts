import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchFundamentalsBrapi, isB3Ticker, mapBrapiToFundamentals } from "../../src/lib/valuation/sources/brapi";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("isB3Ticker", () => {
  it.each(["VALE3", "PETR4", "ITSA4", "EMBJ3", "GRND3", "B3SA3"])("accepts %s", (ticker) => {
    expect(isB3Ticker(ticker)).toBe(true);
  });

  it.each(["AAPL", "MSFT"])("rejects %s", (ticker) => {
    expect(isB3Ticker(ticker)).toBe(false);
  });

  it("returns null when brapi responds with an error status", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response("rate limited", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);

    const fundamentals = await fetchFundamentalsBrapi("ITSA4", { BRAPI_API_KEY: "test-key" });

    expect(fundamentals).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("normalizes Financial Services to Financials", () => {
    const fundamentals = mapBrapiToFundamentals("ROXO34", {
      regularMarketPrice: 10,
      marketCap: 1000,
      sector: "Financial Services",
      longName: "Nu Holdings",
      defaultKeyStatistics: {
        sharesOutstanding: 100,
        netIncomeToCommon: 50,
        trailingEps: 0.5,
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
    });

    expect(fundamentals.sector).toBe("Financials");
  });
});
