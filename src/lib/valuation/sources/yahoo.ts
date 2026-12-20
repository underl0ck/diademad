import YahooFinance from "yahoo-finance2";
import type { ExtendedCookieJar } from "yahoo-finance2/lib/options";
import { ExtendedCookieJar as ExtendedCookieJarValue } from "yahoo-finance2/lib/cookieJar";
import type { D1Like } from "../../../../worker/lib/yahoo-crumb";
import type { Fundamentals, PeerMetrics, PricePoint, PriceSeries } from "../types";
type YahooFinanceType = any;
import {
  BETA_CAP,
  BETA_DEFAULT,
  BETA_FLOOR,
  EQUITY_RISK_PREMIUM,
  TERMINAL_GROWTH_RATE,
  applyMacroAssumptions,
  riskFreeRateForCurrency,
  type MacroRateMap,
} from "../rates";
import { loadMacroRates } from "../../../../worker/lib/macro-rates";
import { applyPeerFallback } from "./peer-fallback";
import { syntheticPeersFor } from "./peers";
import { normalizeSector, resolveSectorFromIndustry } from "./sector";
import { reconcileShareCount } from "./shares";
import { epsDivergenceCheck } from "./eps-divergence";
import {
  getYahooCrumb,
  setYahooCrumb,
  clearYahooCrumb,
  getYahooCooldown,
  setYahooCooldown,
  clearYahooCooldown,
} from "../../../../worker/lib/yahoo-crumb";

export class YahooRateLimitedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "YahooRateLimitedError";
  }
}

export const YAHOO_COOLDOWN_MS = 60_000;

async function buildCookieJar(crumb?: string, cookie?: string): Promise<ExtendedCookieJar> {
  const jar = new ExtendedCookieJarValue();
  if (crumb) {
    await jar.setCookie(`crumb=${crumb}`, "http://config.yf2/");
  }
  if (cookie) {
    for (const part of cookie.split("; ")) {
      const eq = part.indexOf("=");
      if (eq > 0) {
        const key = part.slice(0, eq);
        const value = part.slice(eq + 1);
        await jar.setCookie(`${key}=${value}`, "https://finance.yahoo.com");
      }
    }
  }
  return jar;
}

let yf: YahooFinanceType | null = null;
let yfDb: D1Like | null = null;
let yfJar: ExtendedCookieJar | null = null;

async function getYf(db: D1Like): Promise<YahooFinanceType> {
  if (yf && yfDb === db) return yf;
  const stored = await getYahooCrumb(db);
  const jar = await buildCookieJar(stored?.crumb, stored?.cookie);
  yf = new YahooFinance({ suppressNotices: ["yahooSurvey"], cookieJar: jar });
  yfDb = db;
  yfJar = jar;
  return yf;
}

function jarFromInstance(yfInstance: YahooFinanceType): ExtendedCookieJar | null {
  return (yfInstance?._opts?.cookieJar as ExtendedCookieJar | undefined) ?? yfJar ?? null;
}

function isRateLimitError(msg: string): boolean {
  return msg.includes("429") || msg.toLowerCase().includes("rate limit");
}

function isRetryableYahooError(msg: string): boolean {
  const lower = msg.toLowerCase();
  return lower.includes("invalid crumb") || lower.includes("crumb");
}

async function withYahooRetry<T>(
  db: D1Like,
  op: (yf: YahooFinanceType) => Promise<T>,
): Promise<T> {
  try {
    const cooldownUntil = await getYahooCooldown(db);
    if (cooldownUntil != null && cooldownUntil > Date.now()) {
      throw new YahooRateLimitedError(
        `Yahoo is cooling down until ${new Date(cooldownUntil).toISOString()}`,
      );
    }
  } catch (err) {
    if (err instanceof YahooRateLimitedError) throw err;
    console.warn("[yahoo] failed to read cooldown state:", err instanceof Error ? err.message : String(err));
  }

  let yfInstance: YahooFinanceType;
  try {
    yfInstance = await getYf(db);
    const result = await op(yfInstance);
    // Persist crumb + cookies after every successful Yahoo fetch so cold
    // starts reuse the stored crumb instead of re-fetching (and risking 429).
    await persistCrumb(db, jarFromInstance(yfInstance));
    await clearCooldownBestEffort(db);
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (isRateLimitError(msg)) {
      // Rate-limited: retrying would only increase the request rate. Fail fast
      // so the route can return a 503 instead of hammering Yahoo again.
      await enterCooldownBestEffort(db, msg);
      throw new YahooRateLimitedError(msg);
    }
    if (isRetryableYahooError(msg)) {
      // Stale/invalid crumb — clear it and retry once with a fresh jar.
      console.warn("[yahoo] retrying after error:", msg);
      await clearYahooCrumb(db);
      yf = null;
      yfDb = null;
      yfJar = null;
      const fresh = await getYf(db);
      try {
        const result = await op(fresh);
        await persistCrumb(db, jarFromInstance(fresh));
        await clearCooldownBestEffort(db);
        return result;
      } catch (retryErr) {
        const retryMsg = retryErr instanceof Error ? retryErr.message : String(retryErr);
        if (isRateLimitError(retryMsg)) {
          await enterCooldownBestEffort(db, retryMsg);
          throw new YahooRateLimitedError(retryMsg);
        }
        throw retryErr;
      }
    }
    throw err;
  }
}

async function enterCooldownBestEffort(db: D1Like, sourceError: string): Promise<void> {
  const cooldownUntil = Date.now() + YAHOO_COOLDOWN_MS;
  console.warn(
    `[yahoo] crumb rate-limited - entering 60s cooldown until ${new Date(cooldownUntil).toISOString()}: ${sourceError}`,
  );
  try {
    await setYahooCooldown(db, cooldownUntil);
  } catch (err) {
    console.error("[yahoo] failed to persist cooldown state:", err);
  }
}

async function clearCooldownBestEffort(db: D1Like): Promise<void> {
  try {
    await clearYahooCooldown(db);
  } catch (err) {
    console.error("[yahoo] failed to clear cooldown state:", err);
  }
}

async function persistCrumb(db: D1Like, jar: ExtendedCookieJar | null): Promise<void> {
  console.log("[persistCrumb] entered jarNull=", jar == null);
  if (!jar) return;
  try {
    const crumbCookies = await jar.getCookies("http://config.yf2/");
    const crumb = crumbCookies.find((c) => c.key === "crumb")?.value;
    console.log("[persistCrumb] crumbFound=", Boolean(crumb), "crumbCookies=", crumbCookies.length);
    if (!crumb) return;

    const sessionCookies = await jar.getCookies("https://finance.yahoo.com");
    const cookie = sessionCookies
      .map((c) => `${c.key}=${c.value}`)
      .join("; ");
    console.log("[persistCrumb] sessionCookies=", sessionCookies.length, "cookieLen=", cookie.length);

    await setYahooCrumb(db, crumb, cookie);
    console.log("[yahoo] persisted crumb to D1");
  } catch (e) {
    console.error("[yahoo] persistCrumb failed:", e);
  }
}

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

function normalizeCurrency(v: unknown): string | null {
  const value = str(v);
  return value ? value.trim().toUpperCase() : null;
}

function toB3Symbol(ticker: string): string {
  const t = ticker.toUpperCase().trim();
  if (t.endsWith(".SA")) return t;
  return /^[A-Z][A-Z0-9]{2,4}\d$/.test(t) ? `${t}.SA` : t;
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
  commonDividendsPaid: number | null;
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
      commonDividendsPaid: pickNum(s, "commonDividendsPaid", "commonStockDividendPaid", "cashDividendsPaid"),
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

async function fetchAnnualHistory(db: D1Like, symbol: string): Promise<AnnualRow[] | null> {
  try {
    const period1 = new Date();
    period1.setFullYear(period1.getFullYear() - 7);
    const series = await withYahooRetry(db, (yf) =>
      yf.fundamentalsTimeSeries(symbol, {
        period1: period1.toISOString().slice(0, 10),
        type: "annual",
        module: "all",
      }),
    );
    if (!Array.isArray(series) || series.length === 0) return null;
    return toAnnualRows(series as AnyObj[]);
  } catch (err) {
    console.warn(`[yahoo] fundamentalsTimeSeries failed for ${symbol}:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

export async function fetchFundamentalsYahoo(db: D1Like, ticker: string): Promise<Fundamentals | null> {
  const symbol = toB3Symbol(ticker);
  const normTicker = ticker.toUpperCase().replace(/\.SA$/i, "");
  try {
    const [summary, annual] = await Promise.all([
      withYahooRetry(db, (yf) =>
        yf.quoteSummary(symbol, {
          modules: [
            "defaultKeyStatistics",
            "financialData",
            "summaryDetail",
            "summaryProfile",
            "price",
          ],
        } as any),
      ),
      fetchAnnualHistory(db, symbol),
    ]);

    if (!annual || annual.length < 3) {
      console.warn(`[yahoo] insufficient annual history for ${symbol}: ${annual?.length ?? 0} valid years (need >=3)`);
      return null;
    }

    const macroRates = await loadMacroRates(db);
    const fundamentals = mapYahooToFundamentals(normTicker, summary as AnyObj, annual.slice(-5), macroRates);
    return fundamentals ? applyPeerFallback(fundamentals, (tickers) => fetchYahooPeerMetrics(db, tickers)) : null;
  } catch (err) {
    if (err instanceof YahooRateLimitedError) throw err;
    console.warn(`[yahoo] fetch failed for ${symbol}:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

function positiveMetric(...values: unknown[]): number | null {
  for (const value of values) {
    const metric = num(value);
    if (metric != null && metric > 0) return metric;
  }
  return null;
}

export function mapYahooPeerMetrics(ticker: string, summary: AnyObj): PeerMetrics | null {
  const statistics = (summary.defaultKeyStatistics ?? {}) as AnyObj;
  const details = (summary.summaryDetail ?? {}) as AnyObj;
  const profile = (summary.summaryProfile ?? {}) as AnyObj;

  const metrics = {
    peRatio: positiveMetric(details.trailingPE, statistics.trailingPE, details.forwardPE, statistics.forwardPE),
    evToEbitda: positiveMetric(statistics.enterpriseToEbitda),
    pbRatio: positiveMetric(statistics.priceToBook),
    priceToSales: positiveMetric(details.priceToSalesTrailing12Months, statistics.priceToSalesTrailing12Months),
    evToRevenue: positiveMetric(statistics.enterpriseToRevenue),
    evToEbit: positiveMetric(statistics.enterpriseToEbit),
  };
  if (Object.values(metrics).every((metric) => metric == null)) return null;

  const name = str(profile.longName) ?? str(profile.shortName) ?? ticker;
  const industry = str(profile.industry) ?? "";
  const sector = normalizeSector(str(profile.sector) ?? "Unknown", name, industry);
  return {
    ticker: ticker.toUpperCase().replace(/\.SA$/i, ""),
    sector,
    ...metrics,
  };
}

export async function fetchYahooPeerMetrics(db: D1Like, tickers: readonly string[]): Promise<PeerMetrics[]> {
  const peers = await Promise.all(tickers.map(async (ticker) => {
    const symbol = toB3Symbol(ticker);
    try {
      const summary = await withYahooRetry(db, (yf) =>
        yf.quoteSummary(symbol, {
          modules: ["defaultKeyStatistics", "summaryDetail", "summaryProfile"],
        } as any),
      );
      const peer = mapYahooPeerMetrics(ticker, summary as AnyObj);
      if (!peer) console.warn(`[yahoo] no usable peer multiples for ${symbol}`);
      return peer;
    } catch (err) {
      console.warn(`[yahoo] peer quote failed for ${symbol}:`, err instanceof Error ? err.message : String(err));
      return null;
    }
  }));
  return peers.filter((peer): peer is PeerMetrics => peer !== null);
}

export async function fetchPriceSeriesYahoo(db: D1Like, ticker: string): Promise<PriceSeries | null> {
  const symbol = toB3Symbol(ticker);
  try {
    const fiveYearsAgo = Math.floor(Date.now() / 1000) - (5 * 365 * 24 * 60 * 60);
    const result = await withYahooRetry<{ quotes: unknown[] }>(db, (yf) =>
      yf.chart(symbol, { period1: fiveYearsAgo, interval: "1wk" }),
    );
    const points = sanitizeYahooPriceQuotes(result.quotes as Array<{
      date?: unknown;
      open?: unknown;
      high?: unknown;
      low?: unknown;
      close?: unknown;
      volume?: unknown;
    }>);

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

function positivePriceOrNull(value: unknown): number | null {
  return isNum(value) && value > 0 ? value : null;
}

export function sanitizeYahooPriceQuotes(
  quotes: Array<{
    date?: unknown;
    open?: unknown;
    high?: unknown;
    low?: unknown;
    close?: unknown;
    volume?: unknown;
  }>,
): PricePoint[] {
  return quotes.flatMap((quote) => {
    if (
      !(quote.date instanceof Date) ||
      !Number.isFinite(quote.date.getTime()) ||
      !isNum(quote.close) ||
      quote.close <= 0
    ) {
      return [];
    }

    return [{
      date: quote.date.toISOString().slice(0, 10),
      open: positivePriceOrNull(quote.open),
      high: positivePriceOrNull(quote.high),
      low: positivePriceOrNull(quote.low),
      close: quote.close,
      volume: isNum(quote.volume) ? quote.volume : null,
    }];
  });
}

export function mapYahooToFundamentals(
  ticker: string,
  r: AnyObj,
  annual: AnnualRow[],
  macroRates: MacroRateMap = {},
): Fundamentals | null {
  try {
    const price = (r.price ?? {}) as AnyObj;
    const fd = (r.financialData ?? {}) as AnyObj;
    const sd = (r.summaryDetail ?? {}) as AnyObj;
    const dks = (r.defaultKeyStatistics ?? {}) as AnyObj;
    const profile = (r.summaryProfile ?? {}) as AnyObj;

    const latest = annual[annual.length - 1];
    const oldest = annual[0];
    const yearsSpan = Math.max(1, annual.length - 1);

    const currentPrice = num(price.regularMarketPrice) ?? num(fd.currentPrice);
    const reportedSharesOutstanding = num(price.sharesOutstanding) ?? num(dks.sharesOutstanding) ?? num(dks.impliedSharesOutstanding);
    // Use latest annual revenue from real statements; fall back to financialData only if missing (should not happen given gate)
    const totalRevenue = latest.totalRevenue;
    const marketCap = num(price.marketCap) ?? (currentPrice != null && reportedSharesOutstanding != null ? currentPrice * reportedSharesOutstanding : null);

    // Critical fields: must be valid numbers
    if (currentPrice == null || currentPrice <= 0) return null;
    if (reportedSharesOutstanding == null || reportedSharesOutstanding <= 0) return null;
    if (totalRevenue == null || totalRevenue <= 0) return null;
    if (marketCap == null || marketCap <= 0) return null;

    const detectedCurrency = normalizeCurrency(price.currency) ?? normalizeCurrency(fd.currency);
    const currencyFallback = detectedCurrency == null;
    const currency = detectedCurrency ?? "USD";
    const reportingCurrency = normalizeCurrency(fd.financialCurrency) ?? undefined;

    const shareReconciliation = reconcileShareCount(currentPrice, reportedSharesOutstanding, marketCap);
    const sharesOutstanding = shareReconciliation.sharesOutstanding;

    const netIncomeTTM = num(dks.netIncomeToCommon) ?? latest.netIncome;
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
    const hasHistoricalRevenueGrowth = oldest.totalRevenue > 0 && latest.totalRevenue > 0;
    const revenueGrowth5Y = hasHistoricalRevenueGrowth
      ? Math.pow(latest.totalRevenue / oldest.totalRevenue, 1 / yearsSpan) - 1
      : (num(fd.revenueGrowth) ?? 0);
    const epsOldest = oldest.netIncome / sharesOutstanding;
    const epsLatest = latest.netIncome / sharesOutstanding;
    const epsGrowth5Y = epsOldest > 0 && epsLatest > 0
      ? Math.pow(epsLatest / epsOldest, 1 / yearsSpan) - 1
      : (num(fd.earningsGrowth) ?? 0);

    const betaRaw = num(dks.beta);
    const beta = Math.max(BETA_FLOOR, Math.min(BETA_CAP, betaRaw ?? BETA_DEFAULT));
    const dividendYield = num(dks.dividendYield);
    const reportedDividendPerShare = [
      num(sd.dividendRate),
      num(dks.trailingAnnualDividendRate),
      num(dks.dividendRate),
      dividendYield == null ? null : dividendYield * currentPrice,
    ].find((value): value is number => value != null && value > 0);
    const cashDividendsPerShare = latest.commonDividendsPaid == null
      ? null
      : Math.abs(latest.commonDividendsPaid) / sharesOutstanding;
    const lastDividendValue = num(dks.lastDividendValue);
    const dividendPerShare = reportedDividendPerShare
      ?? (cashDividendsPerShare != null && cashDividendsPerShare > 0 ? cashDividendsPerShare : null)
      ?? (lastDividendValue != null && lastDividendValue > 0 ? lastDividendValue : 0);
    const epsForward = num(dks.forwardEps) ?? (epsTTM * (1 + epsGrowth5Y));

    const targetHigh = num(fd.targetHighPrice);
    const targetLow = num(fd.targetLowPrice);
    const analystTargetPrice =
      num(fd.targetMeanPrice) ??
      num(fd.targetMedianPrice) ??
      (targetHigh != null && targetLow != null ? (targetHigh + targetLow) / 2 : null) ??
      null;

    let sector = str(profile.sector) ?? str(price.sector);
    const name = str(price.longName) ?? str(price.shortName) ?? ticker;
    const industry = str(profile.industry) ?? "";
    sector = resolveSectorFromIndustry(sector, name, industry, ticker);

    const payoutRatio = num(dks.payoutRatio) ?? (epsTTM > 0 ? Math.max(0, dividendPerShare / epsTTM) : 0);

    const taxRate = (latest.pretaxIncome != null && latest.pretaxIncome > 0 && latest.taxProvision != null)
      ? Math.max(0, Math.min(0.5, latest.taxProvision / latest.pretaxIncome))
      : 0.34; // TODO: improve tax normalization
    const epsDivergence = epsDivergenceCheck(epsTTM, netIncomeTTM, sharesOutstanding);
    const dataWarnings = [
      ...(shareReconciliation.warning ? [shareReconciliation.warning] : []),
      ...(epsDivergence ? ["eps_ttm_divergent"] : []),
    ];

    const fundamentals: Fundamentals = {
      ticker,
      name,
      sector,
      currency,
      reportingCurrency,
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
      revenueGrowthSource: hasHistoricalRevenueGrowth ? "historical" : "fallback",
      epsGrowth5Y,
      beta,
      betaRaw,
      betaDefaulted: betaRaw == null,
      riskFreeRate: riskFreeRateForCurrency(currency),
      equityRiskPremium: EQUITY_RISK_PREMIUM,
      longTermGrowthRate: TERMINAL_GROWTH_RATE,
      analystTargetPrice,
      analystTargetLow: targetLow,
      analystTargetHigh: targetHigh,
      peers: syntheticPeersFor(ticker), // TODO: replace with live peers
      source: "yahoo",
      asOf: new Date().toISOString(),
      dataWarnings: dataWarnings.length > 0 ? dataWarnings : undefined,
      shareCountReconciliation: shareReconciliation.reconciled
        ? {
            original: shareReconciliation.originalSharesOutstanding,
            adjusted: shareReconciliation.sharesOutstanding,
            percentChange: shareReconciliation.percentChange ?? 0,
          }
        : undefined,
      epsDivergence: epsDivergence ?? undefined,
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

    return applyMacroAssumptions(fundamentals, macroRates, {
      unknownCurrencyFallback: currencyFallback,
    });
  } catch (err) {
    console.warn(`[yahoo] mapping failed for ${ticker}:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}
