import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchFundamentalsBrapi, isB3Ticker, mapBrapiToFundamentals } from "../../src/lib/valuation/sources/brapi";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const makeResponse = () => ({
  regularMarketPrice: 10,
  marketCap: 1000,
  sector: "Industrials",
  longName: "Test Co",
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

  it("normalizes Financial Services to Banks", () => {
    const fundamentals = mapBrapiToFundamentals("ROXO34", {
      regularMarketPrice: 10,
      marketCap: 1000,
      sector: "Financial Services",
      longName: "Nu Pagamentos S.A.",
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

    expect(fundamentals.sector).toBe("Banks");
  });

  it("maps holding companies to Holding Companies", () => {
    const fundamentals = mapBrapiToFundamentals("ITSA4", {
      ...makeResponse(),
      sector: "Financial Services",
      longName: "Itausa SA Non-Cum Perp Pfd Registered Shs",
    });

    expect(fundamentals.sector).toBe("Holding Companies");
  });

  it("maps an unknown sector to Basic Materials from a mining industry", () => {
    const fundamentals = mapBrapiToFundamentals("VALE3", {
      ...makeResponse(),
      sector: "Unknown",
      industry: "Metals & Mining",
    });

    expect(fundamentals.sector).toBe("Basic Materials");
  });

  it("maps a null sector to Energy from an oil and gas industry", () => {
    const response = makeResponse();
    const fundamentals = mapBrapiToFundamentals("PETR4", {
      ...response,
      sector: null,
      industry: "Oil & Gas Integrated",
    });

    expect(fundamentals.sector).toBe("Energy");
  });

  it("maps brapi's Portuguese mining profile to Basic Materials", () => {
    const response = makeResponse();
    const fundamentals = mapBrapiToFundamentals("VALE3", {
      ...response,
      sector: undefined,
      summaryProfile: {
        sector: "Materiais Básicos",
        industry: "Mineração de Minerais Metálicos",
      },
    });

    expect(fundamentals.sector).toBe("Basic Materials");
  });
});

describe("mapBrapiToFundamentals analyst targets", () => {
  it("uses targetMedianPrice when targetMeanPrice is missing", () => {
    const fundamentals = mapBrapiToFundamentals("VALE3", {
      ...makeResponse(),
      targetMedianPrice: 70,
    });

    expect(fundamentals.analystTargetPrice).toBe(70);
  });

  it("averages targetHighPrice and targetLowPrice when mean and median are missing", () => {
    const fundamentals = mapBrapiToFundamentals("VALE3", {
      ...makeResponse(),
      targetHighPrice: 80,
      targetLowPrice: 60,
    });

    expect(fundamentals.analystTargetPrice).toBe(70);
  });

  it("reads target fallbacks from financialData", () => {
    const response = makeResponse();
    const fundamentals = mapBrapiToFundamentals("VALE3", {
      ...response,
      financialData: { ...response.financialData, targetMedianPrice: 75 },
    });

    expect(fundamentals.analystTargetPrice).toBe(75);
  });
});

describe("mapBrapiToFundamentals forward EPS sanity", () => {
  it("falls back to trailing EPS when forward EPS is anomalously low", () => {
    const response = makeResponse();
    const fundamentals = mapBrapiToFundamentals("VALE3", {
      ...response,
      defaultKeyStatistics: { ...response.defaultKeyStatistics, forwardEps: 0.2155 },
    });

    expect(fundamentals.epsTTM).toBe(0.5);
    expect(fundamentals.epsForward).toBe(0.5);
  });
});

describe("mapBrapiToFundamentals share count integrity", () => {
  it("uses BRL risk-free rate for B3 fundamentals", () => {
    const fundamentals = mapBrapiToFundamentals("VALE3", makeResponse());

    expect(fundamentals.riskFreeRate).toBeCloseTo(0.1375, 5);
  });

  it("reconciles reported shares against market cap when they diverge", () => {
    const response = makeResponse();
    const price = 38.8;
    const marketCap = 427_654_578_176;
    const impliedShares = marketCap / price;
    const netIncome = 44_857_000_000;

    const fundamentals = mapBrapiToFundamentals("ITUB4", {
      ...response,
      regularMarketPrice: price,
      marketCap,
      defaultKeyStatistics: {
        ...response.defaultKeyStatistics,
        sharesOutstanding: 5_404_282_925,
        netIncomeToCommon: netIncome,
        trailingEps: 4.23,
      },
    });

    expect(fundamentals.sharesOutstanding).toBe(impliedShares);
    expect(fundamentals.epsTTM).toBe(netIncome / impliedShares);
    expect(fundamentals.dataWarnings).toContain("share_count_reconciled");
  });

  it("reconciles PETR4 when the share-count mismatch is about 10%", () => {
    const response = makeResponse();
    const fundamentals = mapBrapiToFundamentals("PETR4", {
      ...response,
      defaultKeyStatistics: {
        ...response.defaultKeyStatistics,
        sharesOutstanding: 90.1,
      },
    });

    expect(fundamentals.sharesOutstanding).toBe(100);
    expect(fundamentals.currentPrice * fundamentals.sharesOutstanding).toBe(fundamentals.marketCap);
    expect(fundamentals.dataWarnings).toContain("share_count_reconciled");
  });

  it("keeps consistent reported shares unchanged", () => {
    const fundamentals = mapBrapiToFundamentals("VALE3", makeResponse());

    expect(fundamentals.sharesOutstanding).toBe(100);
    expect(fundamentals.dataWarnings).toEqual(["macro_rate_fallback_constant"]);
  });

  it("injects centralized macro assumptions and beta default metadata", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-20T00:00:00.000Z"));
    const fundamentals = mapBrapiToFundamentals("VALE3", makeResponse());

    expect(fundamentals.riskFreeRate).toBeCloseTo(0.1375, 5);
    expect(fundamentals.equityRiskPremium).toBeCloseTo(0.055, 5);
    expect(fundamentals.longTermGrowthRate).toBeCloseTo(0.045, 5);
    expect(fundamentals.riskFreeRateAsOf).toBe("2026-12-09");
    expect(fundamentals.riskFreeRateSource).toMatch(/BCB Copom/);
    expect(fundamentals.terminalGrowthBasis).toBe("nominal");
    expect(fundamentals.dataWarnings).toContain("macro_rate_fallback_constant");
    expect(fundamentals.betaRaw).toBeNull();
    expect(fundamentals.beta).toBe(1);
    expect(fundamentals.betaDefaulted).toBe(true);
  });

  it("uses a macro_rates override when supplied", () => {
    const fundamentals = mapBrapiToFundamentals("VALE3", makeResponse(), {
      BRL: {
        currency: "BRL",
        riskFreeRate: 0.12,
        asOf: "2026-12-15",
        source: "test macro row",
      },
    });
    expect(fundamentals.riskFreeRate).toBeCloseTo(0.12, 5);
    expect(fundamentals.riskFreeRateAsOf).toBe("2026-12-15");
    expect(fundamentals.riskFreeRateSource).toBe("test macro row");
    expect(fundamentals.dataWarnings ?? []).not.toContain("macro_rate_fallback_constant");
  });
});
