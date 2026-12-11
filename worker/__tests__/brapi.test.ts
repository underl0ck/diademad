import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchFundamentalsBrapi, isB3Ticker } from "../lib/brapi";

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

  it("retries a 429 response and returns the subsequent successful response", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("rate limited", {
        status: 429,
        headers: { "Retry-After": "0" },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        results: [{
          regularMarketPrice: 10,
          marketCap: 1000,
          longName: "Example Corporation",
          sector: "Technology",
          balanceSheetHistory: [{ totalStockholderEquity: 500 }],
          incomeStatementHistory: [{ operatingIncome: 80, netIncome: 100 }],
          cashflowHistory: [{ freeCashFlow: 50 }],
          defaultKeyStatistics: { sharesOutstanding: 100, trailingEps: 1, beta: 1 },
          financialData: {
            totalRevenue: 500,
            ebitda: 100,
            totalDebt: 50,
            totalCash: 20,
            freeCashflow: 50,
            operatingCashflow: 60,
            revenueGrowth: 0.05,
            earningsGrowth: 0.05,
          },
        }],
      }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const pending = fetchFundamentalsBrapi("ITSA4", { BRAPI_API_KEY: "test-key" });
    await vi.runAllTimersAsync();
    const fundamentals = await pending;

    expect(fundamentals?.source).toBe("brapi");
    expect(fundamentals?.ticker).toBe("ITSA4");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
