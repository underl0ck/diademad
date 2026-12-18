import { describe, expect, it } from "vitest";
import { ITUB_MOCK } from "../../src/lib/mock/fundamentals";
import { isBdrTicker, runTickerModels } from "./valuation";

describe("BDR valuation models", () => {
  it("uses only P/E, P/B, and analyst consensus for BDRs", () => {
    const fundamentals = { ...ITUB_MOCK, ticker: "ROXO34" };

    const results = runTickerModels("ROXO34", { ...fundamentals, peers: [] });
    expect(results.map((result) => result.modelId)).toEqual([
      "pe",
      "pb",
      "analyst_consensus",
    ]);
    const pe = results.find((result) => result.modelId === "pe");
    expect(pe?.status).toBe("n/a");
    if (pe?.status === "n/a") expect(pe.reasonCategory).toBe("missing_peers");
  });

  it("detects BDR suffixes with or without the Yahoo exchange suffix", () => {
    expect(isBdrTicker("ROXO34")).toBe(true);
    expect(isBdrTicker("ROXO34.SA")).toBe(true);
    expect(isBdrTicker("ROXO31")).toBe(false);
  });
});

describe("ADR currency mismatch exclusion", () => {
  const adrFundamentals = {
    ...ITUB_MOCK,
    ticker: "ABEV",
    sector: "Consumer Defensive",
    currency: "USD",
    reportingCurrency: "BRL",
  };

  it("excludes reporting-currency models when reportingCurrency differs from currency", () => {
    const results = runTickerModels("ABEV", adrFundamentals);
    const excluded = results.filter(
      (r) => r.status === "n/a" && r.reason === "currency_mismatch",
    );
    expect(excluded.length).toBeGreaterThan(0);
    expect(results.find((r) => r.modelId === "dcf")?.status).toBe("n/a");
    expect(results.find((r) => r.modelId === "dcf")?.reason).toBe("currency_mismatch");
    expect(results.find((r) => r.modelId === "fcfe")?.status).toBe("n/a");
    expect(results.find((r) => r.modelId === "fcfe")?.reason).toBe("currency_mismatch");
    expect(results.find((r) => r.modelId === "residual_income")?.status).toBe("n/a");
    expect(results.find((r) => r.modelId === "residual_income")?.reason).toBe("currency_mismatch");
    expect(results.find((r) => r.modelId === "epv")?.status).toBe("n/a");
    expect(results.find((r) => r.modelId === "epv")?.reason).toBe("currency_mismatch");
    const evEbitda = results.find((r) => r.modelId === "ev_ebitda");
    expect(evEbitda?.status).toBe("n/a");
    expect(["currency_mismatch", "missing_inputs"]).toContain(evEbitda?.reason);
  });

  it("keeps safe models running for ADR tickers", () => {
    const results = runTickerModels("ABEV", adrFundamentals);
    const capEarnings = results.find((r) => r.modelId === "cap_earnings");
    expect(capEarnings?.status).toBe("ok");
    const pe = results.find((r) => r.modelId === "pe");
    if (pe?.status === "ok") expect(pe.fairValue).toBeGreaterThan(0);
    const ddm = results.find((r) => r.modelId === "ddm");
    if (ddm?.status === "ok") expect(ddm.fairValue).toBeGreaterThan(0);
    const divGrowth = results.find((r) => r.modelId === "dividend_growth");
    if (divGrowth?.status === "ok") expect(divGrowth.fairValue).toBeGreaterThan(0);
    const divMulti = results.find((r) => r.modelId === "dividend_multistage");
    if (divMulti?.status === "ok") expect(divMulti.fairValue).toBeGreaterThan(0);
    const safeOk = results.filter(
      (r) => r.status === "ok" && r.modelId !== "analyst_consensus",
    );
    expect(safeOk.length).toBeGreaterThan(0);
  });

  it("does not exclude models when reportingCurrency equals currency", () => {
    const nativeB3 = {
      ...ITUB_MOCK,
      ticker: "PETR4",
      currency: "BRL",
      reportingCurrency: "BRL",
    };
    const results = runTickerModels("PETR4", nativeB3);
    const currencyMismatch = results.filter(
      (r) => r.status === "n/a" && r.reason === "currency_mismatch",
    );
    expect(currencyMismatch).toHaveLength(0);
  });

  it("does not exclude models when reportingCurrency is null", () => {
    const noReporting = {
      ...ITUB_MOCK,
      ticker: "NVDA",
      currency: "USD",
      reportingCurrency: undefined,
    };
    const results = runTickerModels("NVDA", noReporting);
    const currencyMismatch = results.filter(
      (r) => r.status === "n/a" && r.reason === "currency_mismatch",
    );
    expect(currencyMismatch).toHaveLength(0);
  });

  it("prioritizes currency_mismatch over downstream constraints but keeps sector exclusions", () => {
    const tmLike = {
      ...adrFundamentals,
      ticker: "TM",
      sector: "Consumer Cyclical",
      reportingCurrency: "JPY",
      riskFreeRate: 0,
      beta: 0,
      longTermGrowthRate: 0.08,
    };
    const tmResults = runTickerModels("TM", tmLike);
    expect(tmResults.find((r) => r.modelId === "dcf")?.reason).toBe("currency_mismatch");
    expect(tmResults.find((r) => r.modelId === "fcff")?.reason).toBe("currency_mismatch");

    const babaLike = {
      ...adrFundamentals,
      ticker: "BABA",
      sector: "Holding Companies",
      reportingCurrency: "CNY",
    };
    const babaResults = runTickerModels("BABA", babaLike);
    expect(babaResults.find((r) => r.modelId === "dcf")?.reason).toBe("invalid_for_financials");
    expect(babaResults.find((r) => r.modelId === "adjusted_net_assets")?.reason).toBe("currency_mismatch");
  });
});
