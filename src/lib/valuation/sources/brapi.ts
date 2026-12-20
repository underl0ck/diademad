import type { D1Like } from "../../../../worker/lib/yahoo-crumb";
import type { Fundamentals } from "../types";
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
import { resolveSectorFromIndustry } from "./sector";
import { reconcileShareCount } from "./shares";
import { epsDivergenceCheck } from "./eps-divergence";
import { fetchYahooPeerMetrics } from "./yahoo";

const BASE = "https://brapi.dev/api/quote";

export function isB3Ticker(ticker: string): boolean {
  const t = ticker.toUpperCase();
  return t.endsWith(".SA") || /^[A-Z][A-Z0-9]{2,4}\d$/.test(t);
}

function asArray<T = any>(v: unknown): T[] { return Array.isArray(v) ? (v as T[]) : []; }
function num(v: unknown, field: string): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  throw new Error(`Missing/non-numeric field: ${field} (got ${JSON.stringify(v)})`);
}
function numOrNull(v: unknown): number | null { return typeof v === "number" && Number.isFinite(v) ? v : null; }
function str(v: unknown, field: string): string {
  if (typeof v === "string" && v.length > 0) return v;
  throw new Error(`Missing/string field: ${field} (got ${JSON.stringify(v)})`);
}
function padTo5(arr: number[]): number[] {
  if (arr.length === 0) throw new Error("fcfHistory5Y is empty; cannot map fundamentals");
  const out = [...arr];
  while (out.length < 5) out.unshift(out[0]);
  return out.slice(-5);
}

type BrapiQuoteResponse = { results?: any[]; error?: boolean; message?: string };

async function getJson<T>(url: string, key: string): Promise<T> {
  const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
  const text = await res.text();
  if (!res.ok) throw new Error(`brapi ${res.status} ${res.statusText}: ${url} :: ${text.slice(0, 500)}`);
  try { return JSON.parse(text) as T; } catch { throw new Error(`brapi non-JSON: ${url} :: ${text.slice(0, 500)}`); }
}

export async function fetchBrapiFundamentals(
  ticker: string,
  key: string,
  db: D1Like,
): Promise<Fundamentals> {
  const sym = ticker.toUpperCase().replace(/\.SA$/i, "");
  const url = `${BASE}/${sym}?modules=balanceSheetHistory,incomeStatementHistory,cashflowHistory,defaultKeyStatistics,financialData,summaryProfile`;
  const data = await getJson<BrapiQuoteResponse>(url, key);
  const res = data?.results?.[0];
  if (!res || typeof res !== "object") throw new Error(`brapi: missing results[0] for ${ticker}: ${JSON.stringify(data)?.slice(0, 400)}`);
  const macroRates = await loadMacroRates(db);
  const fundamentals = mapBrapiToFundamentals(sym, res, macroRates);
  return applyPeerFallback(fundamentals, (tickers) => fetchYahooPeerMetrics(db, tickers));
}

export async function fetchFundamentalsBrapi(
  ticker: string,
  env: { BRAPI_API_KEY?: string; DB: D1Like },
): Promise<Fundamentals | null> {
  const key = env.BRAPI_API_KEY;
  if (!key) return null;
  try {
    return await fetchBrapiFundamentals(ticker, key, env.DB);
  } catch {
    return null;
  }
}

export function mapBrapiToFundamentals(
  ticker: string,
  res: any,
  macroRates: MacroRateMap = {},
): Fundamentals {
  const dks = res.defaultKeyStatistics ?? {};
  const fd = res.financialData ?? {};
  const profile = res.summaryProfile ?? {};
  const income0 = asArray(res.incomeStatementHistory)[0] ?? {};
  const balance0 = asArray(res.balanceSheetHistory)[0] ?? {};
  const cashflowHist = asArray(res.cashflowHistory);

  const currentPrice = num(res.regularMarketPrice, "regularMarketPrice");
  const reportedSharesOutstanding = num(dks.sharesOutstanding ?? res.sharesOutstanding, "sharesOutstanding");
  const marketCap = num(res.marketCap ?? currentPrice * reportedSharesOutstanding, "marketCap");
  const shareReconciliation = reconcileShareCount(currentPrice, reportedSharesOutstanding, marketCap);
  const sharesOutstanding = shareReconciliation.sharesOutstanding;
  const revenueTTM = num(fd.totalRevenue, "totalRevenue");
  const operatingIncomeTTM = num(income0.operatingIncome, "incomeStatementHistory[0].operatingIncome");
  const ebitdaTTM = num(fd.ebitda, "ebitda");
  const netIncomeTTM = num(dks.netIncomeToCommon ?? income0.netIncome, "netIncomeTTM");
  const reportedEpsTTM = num(dks.trailingEps, "trailingEps");
  const epsTTM = shareReconciliation.reconciled && netIncomeTTM > 0
    ? netIncomeTTM / sharesOutstanding
    : reportedEpsTTM;
  const totalDebt = num(fd.totalDebt, "totalDebt");
  const cashAndEquivalents = num(fd.totalCash, "totalCash");
  const totalEquity = num(balance0.totalStockholderEquity ?? (marketCap / num(dks.priceToBook, "priceToBook")), "totalEquity");
  const freeCashFlowTTM = num(fd.freeCashflow, "freeCashflow");
  const operatingCashFlowTTM = num(fd.operatingCashflow, "operatingCashflow");
  const capitalExpendituresTTM = Math.abs(numOrNull(cashflowHist[0]?.capitalExpenditures) ?? 0);

  const fcfHistoryRaw = cashflowHist
    .slice(0, 5)
    .map((c: any, i: number) => num(c.freeCashFlow ?? c.totalCashFromOperatingActivities, `cashflowHistory[${i}].freeCashFlow`))
    .reverse();
  const fcfHistory5Y = padTo5(fcfHistoryRaw);

  const betaRaw = numOrNull(dks.beta);
  const beta = Math.max(BETA_FLOOR, Math.min(BETA_CAP, betaRaw ?? BETA_DEFAULT));
  const revenueGrowth5Y = numOrNull(fd.revenueGrowthAnnual ?? fd.revenueGrowth) ?? 0;
  const epsGrowth5Y = numOrNull(fd.earningsGrowthAnnual ?? fd.earningsGrowth) ?? 0;
  const dividendPerShare = numOrNull(dks.lastDividendValue) ?? ((numOrNull(dks.dividendYield) ?? 0) * currentPrice);
  const rawEpsForward = numOrNull(dks.forwardEps ?? res.forwardEps) ?? (epsTTM * (1 + epsGrowth5Y));
  const epsForward = shareReconciliation.reconciled
    ? epsTTM * (1 + Math.max(0, epsGrowth5Y))
    : (rawEpsForward && rawEpsForward > 0 && rawEpsForward >= (epsTTM * 0.5)) ? rawEpsForward : epsTTM;

  const targetHigh = numOrNull(res.targetHighPrice ?? dks.targetHighPrice ?? fd.targetHighPrice);
  const targetLow = numOrNull(res.targetLowPrice ?? dks.targetLowPrice ?? fd.targetLowPrice);
  const analystTargetPrice =
    numOrNull(res.targetMeanPrice ?? dks.targetMeanPrice ?? fd.targetMeanPrice) ??
    numOrNull(res.targetMedianPrice ?? dks.targetMedianPrice ?? fd.targetMedianPrice) ??
    (targetHigh != null && targetLow != null ? (targetHigh + targetLow) / 2 : null) ??
    null;

  let sector = typeof res.sector === "string" && res.sector.length > 0 ? res.sector
    : typeof profile.sector === "string" && profile.sector.length > 0 ? profile.sector
    : null;
  const sectorAliases: Record<string, string> = {
    "Materiais Básicos": "Basic Materials",
    "Energia": "Energy",
    "Serviços Financeiros": "Financials",
    "Financeiro": "Financials",
  };
  if (sector != null && sectorAliases[sector]) sector = sectorAliases[sector];
  const name = str(res.longName ?? res.shortName ?? ticker, "name");
  const industry = typeof profile.industry === "string" ? profile.industry
    : typeof res.industry === "string" ? res.industry
    : "";
  sector = resolveSectorFromIndustry(sector, name, industry, ticker, {
    extraBasicMaterials: "minera|metal",
    extraEnergy: "gás|petr",
    extraFinancials: "banc|financeir",
  });
  const epsDivergence = epsDivergenceCheck(epsTTM, netIncomeTTM, sharesOutstanding);
  const dataWarnings = [
    ...(shareReconciliation.warning ? [shareReconciliation.warning] : []),
    ...(epsDivergence ? ["eps_ttm_divergent"] : []),
  ];

  const fundamentals: Fundamentals = {
    ticker, name, sector, currency: "BRL", fiscalYearEnd: "12-31", // TODO: map fiscalYearEnd
    currentPrice, sharesOutstanding, marketCap,
    revenueTTM, operatingIncomeTTM, ebitdaTTM, netIncomeTTM, epsTTM, epsForward,
    totalDebt, cashAndEquivalents, totalEquity,
    investedCapital: totalDebt + totalEquity - cashAndEquivalents, // TODO: refine
    interestExpenseTTM: Math.abs(numOrNull(income0.interestExpense) ?? 0),
    effectiveTaxRate: 0.34, // TODO: derive from statements
    freeCashFlowTTM, operatingCashFlowTTM, capitalExpendituresTTM,
    depreciationAmortizationTTM: Math.abs(numOrNull(cashflowHist[0]?.depreciation) ?? 0),
    changeInWorkingCapitalTTM: numOrNull(cashflowHist[0]?.changeToWorkingCapital) ?? 0,
    fcfHistory5Y,
    dividendPerShare: Math.abs(dividendPerShare), dividendGrowthRate5Y: 0,
    payoutRatio: epsTTM > 0 ? Math.max(0, Math.abs(dividendPerShare) / epsTTM) : 0,
    revenueGrowth5Y, revenueGrowthSource: "fallback", epsGrowth5Y,
    beta,
    betaRaw,
    betaDefaulted: betaRaw == null,
    riskFreeRate: riskFreeRateForCurrency("BRL"),
    equityRiskPremium: EQUITY_RISK_PREMIUM,
    longTermGrowthRate: TERMINAL_GROWTH_RATE,
    analystTargetPrice,
    analystTargetLow: targetLow,
    analystTargetHigh: targetHigh,
    peers: syntheticPeersFor(ticker), // TODO: replace with live peers
    source: "brapi",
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

  if (fundamentals.sharesOutstanding <= 0) throw new Error("sharesOutstanding <= 0");
  if (fundamentals.currentPrice <= 0) throw new Error("currentPrice <= 0");
  if (fundamentals.revenueTTM <= 0) throw new Error("revenueTTM <= 0");
  return applyMacroAssumptions(fundamentals, macroRates);
}
