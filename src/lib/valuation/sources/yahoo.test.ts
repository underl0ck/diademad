import { describe, expect, it } from "vitest";
import {
  mapYahooPeerMetrics,
  mapYahooToFundamentals,
  sanitizeYahooPriceQuotes,
} from "./yahoo";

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
  extra: {
    industry?: string;
    financialData?: Record<string, number | string>;
    longName?: string;
    currency?: string;
    summaryDetail?: Record<string, number>;
  } = {},
) => ({
  price: {
    regularMarketPrice: 10,
    sharesOutstanding: 100,
    marketCap: 1000,
    currency: extra.currency ?? "BRL",
    shortName: "WEG",
    longName: extra.longName,
  },
  defaultKeyStatistics: { trailingEps: 1, beta: 1, ...defaultKeyStatistics },
  financialData: extra.financialData ?? {},
  summaryDetail: extra.summaryDetail ?? {},
  summaryProfile: { sector, industry: extra.industry },
});

describe("Yahoo historical price sanitization", () => {
  it("nulls invalid OHLC values when close is usable and excludes invalid closes", () => {
    const points = sanitizeYahooPriceQuotes([
      {
        date: new Date("2026-12-11T00:00:00.000Z"),
        open: 0,
        high: 0,
        low: null,
        close: 38.79,
        volume: 0,
      },
      {
        date: new Date("2026-12-04T00:00:00.000Z"),
        open: undefined,
        high: 40,
        low: 39,
        close: 0,
        volume: undefined,
      },
    ]);

    expect(points).toEqual([{
      date: "2026-12-11",
      open: null,
      high: null,
      low: null,
      close: 38.79,
      volume: 0,
    }]);
  });
});

describe("Yahoo OHLC sanitization edge cases", () => {
  it("nulls zero OHLC when close is valid", () => {
    const points = sanitizeYahooPriceQuotes([
      {
        date: new Date("2026-12-11T00:00:00.000Z"),
        open: 0,
        high: 0,
        low: 0,
        close: 39.79,
        volume: 0,
      },
    ]);

    expect(points).toEqual([{
      date: "2026-12-11",
      open: null,
      high: null,
      low: null,
      close: 39.79,
      volume: 0,
    }]);
  });

  it("drops quotes with close 0", () => {
    const points = sanitizeYahooPriceQuotes([
      {
        date: new Date("2026-12-11T00:00:00.000Z"),
        open: 39,
        high: 40,
        low: 38,
        close: 0,
        volume: 1000,
      },
      {
        date: new Date("2026-12-04T00:00:00.000Z"),
        open: 38,
        high: 39,
        low: 37,
        close: 38.5,
        volume: 1000,
      },
    ]);

    expect(points).toHaveLength(1);
    expect(points[0]?.close).toBe(38.5);
  });

  it("drops quotes with close null", () => {
    const points = sanitizeYahooPriceQuotes([
      {
        date: new Date("2026-12-11T00:00:00.000Z"),
        open: 39,
        high: 40,
        low: 38,
        close: null,
        volume: 1000,
      },
      {
        date: new Date("2026-12-04T00:00:00.000Z"),
        open: 38,
        high: 39,
        low: 37,
        close: 38.5,
        volume: 1000,
      },
    ]);

    expect(points).toHaveLength(1);
    expect(points[0]?.close).toBe(38.5);
  });

  it("keeps volume 0 as valid", () => {
    const points = sanitizeYahooPriceQuotes([
      {
        date: new Date("2026-12-11T00:00:00.000Z"),
        open: 39,
        high: 40,
        low: 38,
        close: 39.79,
        volume: 0,
      },
    ]);

    expect(points[0]?.volume).toBe(0);
  });
});

describe("Yahoo peer multiple mapping", () => {
  it("maps live valuation multiples and sector data", () => {
    const peer = mapYahooPeerMetrics("GOOGL", {
      defaultKeyStatistics: {
        enterpriseToEbitda: 18,
        enterpriseToRevenue: 8,
        priceToBook: 6,
        enterpriseToEbit: 20,
      },
      summaryDetail: {
        trailingPE: 25,
        priceToSalesTrailing12Months: 8,
      },
      summaryProfile: { sector: "Technology" },
    });

    expect(peer).toEqual({
      ticker: "GOOGL",
      sector: "Technology",
      peRatio: 25,
      evToEbitda: 18,
      pbRatio: 6,
      priceToSales: 8,
      evToRevenue: 8,
      evToEbit: 20,
    });
  });

  it("rejects Yahoo peer quotes without any usable multiples", () => {
    expect(mapYahooPeerMetrics("ORCL", {
      defaultKeyStatistics: {},
      summaryDetail: {},
      summaryProfile: { sector: "Technology" },
    })).toBeNull();
  });
});

describe("mapYahooToFundamentals currency", () => {
  it("uses the currency returned by Yahoo for ADRs", () => {
    const fundamentals = mapYahooToFundamentals(
      "ITUB",
      summary({}, "Financial Services", { currency: "usd" }),
      annual,
    );

    expect(fundamentals?.currency).toBe("USD");
    expect(fundamentals?.riskFreeRate).toBeCloseTo(0.042, 5);
  });

  it("uses the currency returned by Yahoo for B3 tickers", () => {
    const fundamentals = mapYahooToFundamentals(
      "ITUB4",
      summary({}, "Financial Services", { currency: "BRL" }),
      annual,
    );

    expect(fundamentals?.currency).toBe("BRL");
    expect(fundamentals?.riskFreeRate).toBeCloseTo(0.1375, 5);
    expect(fundamentals?.dataWarnings).toContain("macro_rate_fallback_constant");
  });

  it("maps financialData.financialCurrency to reportingCurrency", () => {
    const fundamentals = mapYahooToFundamentals(
      "ABEV",
      summary({}, "Consumer Defensive", { currency: "USD", financialData: { financialCurrency: "BRL" } }),
      annual,
    );

    expect(fundamentals?.currency).toBe("USD");
    expect(fundamentals?.reportingCurrency).toBe("BRL");
  });

  it("leaves reportingCurrency undefined when financialCurrency is absent", () => {
    const fundamentals = mapYahooToFundamentals(
      "NVDA",
      summary({}, "Technology", { currency: "USD" }),
      annual,
    );

    expect(fundamentals?.currency).toBe("USD");
    expect(fundamentals?.reportingCurrency).toBeUndefined();
  });

  it("falls back to USD with a data warning when currency is missing or empty", () => {
    const fundamentals = mapYahooToFundamentals(
      "UNKNOWN",
      summary({}, "Industrials", { currency: "" }),
      annual,
    );

    expect(fundamentals?.currency).toBe("USD");
    expect(fundamentals?.riskFreeRate).toBeCloseTo(0.042, 5);
    expect(fundamentals?.riskFreeRateSource).toMatch(/US 10Y Treasury/);
    expect(fundamentals?.dataWarnings).toContain("currency_unknown_risk_free_fallback");
  });

  it("falls back to USD with a warning for an unsupported currency code", () => {
    const fundamentals = mapYahooToFundamentals(
      "SAP",
      summary({}, "Technology", { currency: "EUR" }),
      annual,
    );

    expect(fundamentals?.currency).toBe("EUR");
    expect(fundamentals?.riskFreeRate).toBeCloseTo(0.042, 5);
    expect(fundamentals?.dataWarnings).toContain("currency_unknown_risk_free_fallback");
  });

  it("records raw beta and default disclosure when beta is missing", () => {
    const fundamentals = mapYahooToFundamentals(
      "NVDA",
      summary({ beta: undefined as unknown as number }, "Technology", { currency: "USD" }),
      annual,
    );

    expect(fundamentals?.betaRaw).toBeNull();
    expect(fundamentals?.beta).toBe(1);
    expect(fundamentals?.betaDefaulted).toBe(true);
  });
});

describe("mapYahooToFundamentals dividends", () => {
  it("prefers summaryDetail.dividendRate for ADR dividend per share", () => {
    const fundamentals = mapYahooToFundamentals(
      "ABEV",
      summary({
        trailingAnnualDividendRate: 0,
        dividendRate: 0,
        dividendYield: 0,
        lastDividendValue: 0,
      }, "Consumer Defensive", {
        currency: "USD",
        financialData: { financialCurrency: "BRL" },
        summaryDetail: { dividendRate: 0.14 },
      }),
      annual,
    );

    expect(fundamentals?.dividendPerShare).toBeCloseTo(0.14, 5);
  });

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

  it("normalizes Financial Services to Banks", () => {
    const fundamentals = mapYahooToFundamentals(
      "ROXO34",
      summary({}, "Financial Services"),
      annual,
    );

    expect(fundamentals?.sector).toBe("Banks");
  });

  it("maps holding companies to Holding Companies", () => {
    const fundamentals = mapYahooToFundamentals(
      "ITSA4",
      summary({}, "Industrials", {
        industry: "Conglomerates",
        longName: "Itaúsa S.A.",
      }),
      annual,
    );

    expect(fundamentals?.sector).toBe("Holding Companies");
  });

  it("keeps banks classified as Banks when the legal name includes Holding", () => {
    const fundamentals = mapYahooToFundamentals(
      "ITUB4",
      summary({}, "Financial Services", {
        industry: "Banks - Regional",
        longName: "Itaú Unibanco Holding S.A.",
      }),
      annual,
    );

    expect(fundamentals?.sector).toBe("Banks");
  });

  it("maps an unknown sector to Basic Materials from a mining industry", () => {
    const fundamentals = mapYahooToFundamentals(
      "VALE3",
      summary({}, "Unknown", { industry: "Metals & Mining" }),
      annual,
    );

    expect(fundamentals?.sector).toBe("Basic Materials");
  });

  it("maps an unknown sector to Energy from an oil and gas industry", () => {
    const fundamentals = mapYahooToFundamentals(
      "VALE3",
      summary({}, "Unknown Sector", { industry: "Oil & Gas Integrated" }),
      annual,
    );

    expect(fundamentals?.sector).toBe("Energy");
  });
});

describe("mapYahooToFundamentals analyst target fallback", () => {
  it("uses targetMedianPrice when targetMeanPrice is missing", () => {
    const fundamentals = mapYahooToFundamentals(
      "WEGE3",
      summary({}, "Industrials", { financialData: { targetMedianPrice: 12 } }),
      annual,
    );

    expect(fundamentals?.analystTargetPrice).toBe(12);
  });

  it("averages targetHighPrice and targetLowPrice when mean and median are missing", () => {
    const fundamentals = mapYahooToFundamentals(
      "WEGE3",
      summary({}, "Industrials", { financialData: { targetHighPrice: 14, targetLowPrice: 10 } }),
      annual,
    );

    expect(fundamentals?.analystTargetPrice).toBe(12);
  });

  it("returns null when no live analyst target is available (no synthetic fallback)", () => {
    const fundamentals = mapYahooToFundamentals(
      "GRND3",
      summary({}, "Consumer Cyclical", { financialData: {} }),
      annual,
    );

    expect(fundamentals?.analystTargetPrice).toBeNull();
    expect(fundamentals?.analystTargetLow).toBeNull();
    expect(fundamentals?.analystTargetHigh).toBeNull();
  });
});

describe("mapYahooToFundamentals net income", () => {
  it("uses trailing-twelve-month net income from defaultKeyStatistics when present", () => {
    const fundamentals = mapYahooToFundamentals(
      "NVDA",
      summary({ netIncomeToCommon: 300 }),
      annual,
    );

    expect(fundamentals?.netIncomeTTM).toBe(300);
  });

  it("falls back to the latest annual net income when netIncomeToCommon is absent", () => {
    const fundamentals = mapYahooToFundamentals("NVDA", summary({}), annual);

    expect(fundamentals?.netIncomeTTM).toBe(100);
  });
});
