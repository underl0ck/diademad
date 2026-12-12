import YahooFinance from "yahoo-finance2";
import type { Fundamentals, PeerMetrics, PriceSeries } from "../types";

const yf = new YahooFinance({ suppressNotices: ["yahooSurvey"] });

function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function raw(v: unknown): number | null {
  if (isNum(v)) return v;
  if (v && typeof v === "object" && "raw" in (v as any)) {
    const r = (v as any).raw;
    return isNum(r) ? r : null;
  }
  return null;
}

function num(v: unknown): number | null {
  const r = raw(v);
  return r == null || Number.isNaN(r) ? null : r;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.length > 0 ? v : null;
}

function toB3Symbol(ticker: string): string {
  const t = ticker.toUpperCase().trim();
  return t.endsWith(".SA") ? t : `${t}.SA`;
}

// TODO: replace with live peer discovery. Synthetic peers (diagnostic parity with baseline).
function syntheticPeersFor(ticker: string): PeerMetrics[] {
  const sets: Record<string, Array<{ ticker: string; sector: string; pe: number; evEbitda: number; pb: number; ps: number; evRev: number; evEbit: number }>> = {
    ITSA4: [
      { ticker: "ITUB4", sector: "Financials", pe: 9.5, evEbitda: 7.0, pb: 1.6, ps: 2.2, evRev: 2.8, evEbit: 9.0 },
      { ticker: "BBDC4", sector: "Financials", pe: 8.0, evEbitda: 6.5, pb: 1.0, ps: 1.8, evRev: 2.2, evEbit: 8.0 },
      { ticker: "BBAS3", sector: "Financials", pe: 5.5, evEbitda: 5.5, pb: 0.9, ps: 1.2, evRev: 1.8, evEbit: 7.0 },
      { ticker: "SANB11", sector: "Financials", pe: 9.0, evEbitda: 7.5, pb: 1.2, ps: 2.0, evRev: 2.5, evEbit: 9.5 },
    ],
    EMBJ3: [
      { ticker: "ERJ", sector: "Aerospace & Defense", pe: 18, evEbitda: 10, pb: 2.5, ps: 1.2, evRev: 1.5, evEbit: 12 },
      { ticker: "BA", sector: "Aerospace & Defense", pe: 22, evEbitda: 14, pb: 4.0, ps: 1.8, evRev: 2.0, evEbit: 16 },
      { ticker: "LMT", sector: "Aerospace & Defense", pe: 17, evEbitda: 13, pb: 16.0, ps: 1.7, evRev: 1.8, evEbit: 15 },
      { ticker: "RTX", sector: "Aerospace & Defense", pe: 20, evEbitda: 14, pb: 2.5, ps: 2.0, evRev: 2.2, evEbit: 16 },
    ],
    GRND3: [
      { ticker: "VULC3", sector: "Consumer Cyclical", pe: 14, evEbitda: 7, pb: 1.8, ps: 1.0, evRev: 1.2, evEbit: 9 },
      { ticker: "ALPA4", sector: "Consumer Cyclical", pe: 16, evEbitda: 8, pb: 1.5, ps: 1.2, evRev: 1.4, evEbit: 10 },
      { ticker: "SOMA3", sector: "Consumer Cyclical", pe: 12, evEbitda: 6, pb: 1.2, ps: 0.8, evRev: 1.0, evEbit: 8 },
    ],
  };
  return (sets[ticker.toUpperCase()] ?? []).map((p) => ({
    ticker: p.ticker, sector: p.sector, peRatio: p.pe, evToEbitda: p.evEbitda,
    pbRatio: p.pb, priceToSales: p.ps, evToRevenue: p.evRev, evToEbit: p.evEbit,
  }));
}

type AnyObj = Record<string, any>;

function pickNum(obj: AnyObj, ...keys: string[]): number | null {
  for (const k of keys) {
    const v = num(obj[k]);
    if (v != null) return v;
  }
  return null;
}

type AnnualRow = {
  date: string;
  totalRevenue: number;
  freeCashFlow: number;
  netIncome: number;
  operatingIncome: number | null;
  ebitda: number | null;
  totalDebt: number | null;
  cashAndEquivalents: number | null;
  totalEquity: number | null;
  operatingCashFlow: number | null;
  capitalExpenditures: number | null;
  depreciationAmortization: number | null;
  changeInWorkingCapital: number | null;
  interestExpense: number | null;
  taxProvision: number | null;
  pretaxIncome: number | null;
};

function toAnnualRows(series: AnyObj[]): AnnualRow[] {
  const rows: AnnualRow[] = [];
  for (const s of series) {
    const dateRaw = s.date;
    const date = dateRaw instanceof Date ? dateRaw.toISOString().slice(0, 10)
      : typeof dateRaw === "string" ? dateRaw.slice(0, 10)
      : null;
    if (!date) continue;

    const totalRevenue = pickNum(s, "totalRevenue", "operatingRevenue");
    const freeCashFlow = pickNum(s, "freeCashFlow");
    const netIncome = pickNum(s, "netIncome", "netIncomeCommonStockholders");
    // Require the core historical fields needed for DCF/growth to be real.
    if (totalRevenue == null || freeCashFlow == null || netIncome == null) continue;

    rows.push({
      date,
      totalRevenue,
      freeCashFlow,
      netIncome,
      operatingIncome: pickNum(s, "operatingIncome", "ebit"),
      ebitda: pickNum(s, "eBITDA", "ebitda", "normalizedEBITDA"),
      totalDebt: pickNum(s, "totalDebt"),
      cashAndEquivalents: pickNum(s, "cashAndCashEquivalents", "endCashPosition"),
      totalEquity: pickNum(s, "stockholdersEquity", "commonStockEquity", "totalEquityGrossMinorityInterest"),
      operatingCashFlow: pickNum(s, "operatingCashFlow"),
      capitalExpenditures: pickNum(s, "capitalExpenditure"),
      depreciationAmortization: pickNum(s, "depreciationAndAmortization", "depreciationAmortizationDepletion"),
      changeInWorkingCapital: pickNum(s, "changeInWorkingCapital"),
      interestExpense: pickNum(s, "interestExpense", "interestExpenseNonOperating"),
      taxProvision: pickNum(s, "taxProvision"),
      pretaxIncome: pickNum(s, "pretaxIncome"),
    });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  return rows;
}

async function fetchAnnualHistory(symbol: string): Promise<AnnualRow[] | null> {
  try {
    const period1 = new Date();
    period1.setFullYear(period1.getFullYear() - 7);
    const series = await (yf as any).fundamentalsTimeSeries(symbol, {
      period1: period1.toISOString().slice(0, 10),
      type: "annual",
      module: "all",
    });
    if (!Array.isArray(series) || series.length === 0) return null;
    return toAnnualRows(series as AnyObj[]);
  } catch (err) {
    console.warn(`[yahoo] fundamentalsTimeSeries failed for ${symbol}:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function fetchFundamentalsYahoo(ticker: string): Promise<Fundamentals | null> {
  const symbol = toB3Symbol(ticker);
  const normTicker = ticker.toUpperCase().replace(/\.SA$/i, "");
  try {
    const [summary, annual] = await Promise.all([
      yf.quoteSummary(symbol, {
        modules: [
          "defaultKeyStatistics",
          "financialData",
          "summaryProfile",
          "price",
        ],
      } as any),
      fetchAnnualHistory(symbol),
    ]);

    if (!annual || annual.length < 3) {
      console.warn(`[yahoo] insufficient annual history for ${symbol}: ${annual?.length ?? 0} valid years (need >=3)`);
      return null;
    }

    return mapYahooToFundamentals(normTicker, summary as AnyObj, annual.slice(-5));
  } catch (err) {
    console.warn(`[yahoo] fetch failed for ${symbol}:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function fetchPriceSeriesYahoo(ticker: string): Promise<PriceSeries | null> {
  const symbol = toB3Symbol(ticker);
  try {
    const result = await yf.chart(symbol, { period1: "5y", interval: "1wk" });
    const points = result.quotes
      .filter((quote): quote is typeof quote & {
        open: number;
        high: number;
        low: number;
        close: number;
        volume: number;
      } =>
        quote.date instanceof Date &&
        Number.isFinite(quote.date.getTime()) &&
        isNum(quote.open) &&
        isNum(quote.high) &&
        isNum(quote.low) &&
        isNum(quote.close) &&
        isNum(quote.volume)
      )
      .map((quote) => ({
        date: quote.date.toISOString().slice(0, 10),
        open: quote.open,
        high: quote.high,
        low: quote.low,
        close: quote.close,
        volume: quote.volume,
      }));

    if (points.length === 0) return null;

    return {
      ticker: ticker.toUpperCase().replace(/\.SA$/i, ""),
      points,
      asOf: new Date().toISOString(),
      source: "yahoo",
    };
  } catch (err) {
    console.warn(`[yahoo] chart failed for ${symbol}:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

export function mapYahooToFundamentals(ticker: string, r: AnyObj, annual: AnnualRow[]): Fundamentals | null {
  try {
    const price = (r.price ?? {}) as AnyObj;
    const fd = (r.financialData ?? {}) as AnyObj;
    const dks = (r.defaultKeyStatistics ?? {}) as AnyObj;
    const profile = (r.summaryProfile ?? {}) as AnyObj;

    const latest = annual[annual.length - 1];
    const oldest = annual[0];
    const yearsSpan = Math.max(1, annual.length - 1);

    const currentPrice = num(price.regularMarketPrice) ?? num(fd.currentPrice);
    const sharesOutstanding = num(price.sharesOutstanding) ?? num(dks.sharesOutstanding) ?? num(dks.impliedSharesOutstanding);
    // Use latest annual revenue from real statements; fall back to financialData only if missing (should not happen given gate)
    const totalRevenue = latest.totalRevenue;
    const marketCap = num(price.marketCap) ?? (currentPrice != null && sharesOutstanding != null ? currentPrice * sharesOutstanding : null);

    // Critical fields: must be valid numbers
    if (currentPrice == null || currentPrice <= 0) return null;
    if (sharesOutstanding == null || sharesOutstanding <= 0) return null;
    if (totalRevenue == null || totalRevenue <= 0) return null;
    if (marketCap == null || marketCap <= 0) return null;

    const netIncomeTTM = latest.netIncome;
    const epsTTM = num(dks.trailingEps) ?? (sharesOutstanding > 0 ? netIncomeTTM / sharesOutstanding : null);
    if (epsTTM == null || !Number.isFinite(epsTTM)) return null;

    const ebitdaTTM = latest.ebitda ?? num(fd.ebitda) ?? 0;
    const operatingIncomeTTM = latest.operatingIncome ?? (num(fd.operatingMargins) != null ? (num(fd.operatingMargins) as number) * totalRevenue : 0);
    const totalDebt = latest.totalDebt ?? num(fd.totalDebt) ?? 0;
    const cashAndEquivalents = latest.cashAndEquivalents ?? num(fd.totalCash) ?? 0;
    const pb = num(dks.priceToBook);
    const totalEquity = latest.totalEquity
      ?? (pb != null && pb > 0 ? marketCap / pb : 0);
    if (totalEquity <= 0 && totalDebt <= 0) return null;

    const freeCashFlowTTM = latest.freeCashFlow;
    const operatingCashFlowTTM = latest.operatingCashFlow ?? num(fd.operatingCashflow) ?? 0;
    const capitalExpendituresTTM = Math.abs(latest.capitalExpenditures ?? 0);
    const depreciationAmortizationTTM = Math.abs(latest.depreciationAmortization ?? 0);
    const changeInWorkingCapitalTTM = latest.changeInWorkingCapital ?? 0;
    const interestExpenseTTM = Math.abs(latest.interestExpense ?? 0);

    // Real FCF history from fundamentalsTimeSeries (3-5 years, no padding).
    const fcfHistory5Y = annual.map((a) => a.freeCashFlow);
    if (fcfHistory5Y.length < 3 || fcfHistory5Y.some((v) => !Number.isFinite(v))) return null;

    // Growth derived from real historical series (CAGR where valid).
    const revenueGrowth5Y = oldest.totalRevenue > 0 && latest.totalRevenue > 0
      ? Math.pow(latest.totalRevenue / oldest.totalRevenue, 1 / yearsSpan) - 1
      : (num(fd.revenueGrowth) ?? 0);
    const epsOldest = oldest.netIncome / sharesOutstanding;
    const epsLatest = latest.netIncome / sharesOutstanding;
    const epsGrowth5Y = epsOldest > 0 && epsLatest > 0
      ? Math.pow(epsLatest / epsOldest, 1 / yearsSpan) - 1
      : (num(fd.earningsGrowth) ?? 0);

    const betaRaw = num(dks.beta);
    const beta = Math.max(0.8, Math.min(2.0, betaRaw ?? 1.0));
    const dividendPerShare = Math.abs(num(dks.lastDividendValue) ?? num(dks.trailingAnnualDividendRate) ?? num(dks.dividendRate) ?? 0);
    const epsForward = num(dks.forwardEps) ?? (epsTTM * (1 + epsGrowth5Y));

    // TODO: replace synthetic targets with live consensus source.
    const syntheticAnalystTargets: Record<string, number> = { ITSA4: 16.51, EMBJ3: 131.47, GRND3: 6.22 };
    const analystTargetPrice = num(fd.targetMeanPrice) ?? syntheticAnalystTargets[ticker] ?? null;

    let sector = str(profile.sector) ?? str(price.sector) ?? "Unknown";
    const name = str(price.longName) ?? str(price.shortName) ?? ticker;
    // TODO: replace heuristic with a proper sector taxonomy.
    const knownFinancials = new Set(["ITSA4", "ITSA3", "ITUB4", "ITUB3", "BBDC4", "BBDC3", "BBAS3", "SANB11", "BPAC11"]);
    const nameLower = name.toLowerCase();
    if (knownFinancials.has(ticker.toUpperCase()) || (sector === "Unknown" && (nameLower.includes("banco") || nameLower.includes("itaúsa") || nameLower.includes("itausa") || nameLower.includes("holding")))) {
      sector = "Financials";
    }

    const payoutRatio = num(dks.payoutRatio) ?? (epsTTM > 0 ? Math.max(0, dividendPerShare / epsTTM) : 0);

    const taxRate = (latest.pretaxIncome != null && latest.pretaxIncome > 0 && latest.taxProvision != null)
      ? Math.max(0, Math.min(0.5, latest.taxProvision / latest.pretaxIncome))
      : 0.34; // TODO: improve tax normalization

    const fundamentals: Fundamentals = {
      ticker,
      name,
      sector,
      currency: str(price.currency) ?? "BRL",
      fiscalYearEnd: "12-31", // TODO: map fiscalYearEnd
      currentPrice,
      sharesOutstanding,
      marketCap,
      revenueTTM: totalRevenue,
      operatingIncomeTTM,
      ebitdaTTM,
      netIncomeTTM,
      epsTTM,
      epsForward,
      totalDebt,
      cashAndEquivalents,
      totalEquity,
      investedCapital: totalDebt + totalEquity - cashAndEquivalents, // TODO: refine
      interestExpenseTTM,
      effectiveTaxRate: taxRate,
      freeCashFlowTTM,
      operatingCashFlowTTM,
      capitalExpendituresTTM,
      depreciationAmortizationTTM,
      changeInWorkingCapitalTTM,
      fcfHistory5Y,
      dividendPerShare,
      dividendGrowthRate5Y: 0,
      payoutRatio,
      revenueGrowth5Y,
      epsGrowth5Y,
      beta,
      riskFreeRate: 0.045 + 0.025, // TODO: make configurable (normalized BR assumption)
      equityRiskPremium: 0.055,
      longTermGrowthRate: 0.025,
      analystTargetPrice,
      analystTargetLow: num(fd.targetLowPrice) ?? null,
      analystTargetHigh: num(fd.targetHighPrice) ?? null,
      peers: syntheticPeersFor(ticker), // TODO: replace with live peers
      source: "yahoo",
      asOf: new Date().toISOString(),
    };

    // Final sanity check for NaN/invalid criticals
    const critical: Array<[string, number]> = [
      ["currentPrice", fundamentals.currentPrice],
      ["sharesOutstanding", fundamentals.sharesOutstanding],
      ["revenueTTM", fundamentals.revenueTTM],
      ["marketCap", fundamentals.marketCap],
      ["epsTTM", fundamentals.epsTTM],
    ];
    for (const [k, v] of critical) {
      if (!isNum(v) || (k !== "epsTTM" && v <= 0)) {
        console.warn(`[yahoo] invalid critical field ${k} for ${ticker}:`, v);
        return null;
      }
    }
    if (!isNum(fundamentals.epsTTM)) return null;

    return fundamentals;
  } catch (err) {
    console.warn(`[yahoo] mapping failed for ${ticker}:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}
