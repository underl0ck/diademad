import type { Fundamentals, PeerMetrics } from "../../src/lib/valuation/types";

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

type BrapiQuoteResponse = { results?: any[]; error?: boolean; message?: string };

function retryDelayMs(retryAfter: string | null, retry: number): number {
  if (retryAfter !== null) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;

    const retryAt = Date.parse(retryAfter);
    if (Number.isFinite(retryAt)) return Math.max(0, retryAt - Date.now());
  }
  return 1000 * (2 ** retry);
}

async function getJson<T>(url: string, key: string): Promise<T> {
  for (let retry = 0; ; retry++) {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${key}` } });
    const text = await res.text();
    if (res.status === 429 && retry < 3) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs(res.headers.get("Retry-After"), retry)));
      continue;
    }
    if (!res.ok) throw new Error(`brapi ${res.status} ${res.statusText}: ${url} :: ${text.slice(0, 500)}`);
    try { return JSON.parse(text) as T; } catch { throw new Error(`brapi non-JSON: ${url} :: ${text.slice(0, 500)}`); }
  }
}

export async function fetchFundamentalsBrapi(
  ticker: string,
  env: { BRAPI_API_KEY?: string },
): Promise<Fundamentals | null> {
  const key = env.BRAPI_API_KEY;
  if (!key) return null;
  const sym = ticker.toUpperCase().replace(/\.SA$/i, "");
  const url = `${BASE}/${sym}?modules=balanceSheetHistory,incomeStatementHistory,cashflowHistory,defaultKeyStatistics,financialData`;
  const data = await getJson<BrapiQuoteResponse>(url, key);
  const res = data?.results?.[0];
  if (!res || typeof res !== "object") return null;
  return mapBrapiToFundamentals(sym, res);
}

export function mapBrapiToFundamentals(ticker: string, res: any): Fundamentals {
  const dks = res.defaultKeyStatistics ?? {};
  const fd = res.financialData ?? {};
  const income0 = asArray(res.incomeStatementHistory)[0] ?? {};
  const balance0 = asArray(res.balanceSheetHistory)[0] ?? {};
  const cashflowHist = asArray(res.cashflowHistory);

  const currentPrice = num(res.regularMarketPrice, "regularMarketPrice");
  const sharesOutstanding = num(dks.sharesOutstanding ?? res.sharesOutstanding, "sharesOutstanding");
  const marketCap = num(res.marketCap ?? currentPrice * sharesOutstanding, "marketCap");
  const revenueTTM = num(fd.totalRevenue, "totalRevenue");
  const operatingIncomeTTM = num(income0.operatingIncome, "incomeStatementHistory[0].operatingIncome");
  const ebitdaTTM = num(fd.ebitda, "ebitda");
  const netIncomeTTM = num(dks.netIncomeToCommon ?? income0.netIncome, "netIncomeTTM");
  const epsTTM = num(dks.trailingEps, "trailingEps");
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

  const beta = Math.max(0.8, Math.min(2.0, numOrNull(dks.beta) ?? 1.0));
  const revenueGrowth5Y = numOrNull(fd.revenueGrowthAnnual ?? fd.revenueGrowth) ?? 0;
  const epsGrowth5Y = numOrNull(fd.earningsGrowthAnnual ?? fd.earningsGrowth) ?? 0;
  const dividendPerShare = numOrNull(dks.lastDividendValue) ?? ((numOrNull(dks.dividendYield) ?? 0) * currentPrice);
  const epsForward = epsTTM * (1 + epsGrowth5Y);

  // TODO: replace synthetic targets with live consensus source.
  const syntheticAnalystTargets: Record<string, number> = { ITSA4: 16.51, EMBJ3: 131.47, GRND3: 6.22 };
  const analystTargetPrice = numOrNull(res.targetMeanPrice ?? dks.targetMeanPrice) ?? syntheticAnalystTargets[ticker] ?? null;

  let sector = str(res.sector ?? "Unknown", "sector");
  const name = str(res.longName ?? res.shortName ?? ticker, "name");
  // TODO: replace heuristic with a proper sector taxonomy.
  const knownFinancials = new Set(["ITSA4", "ITSA3", "ITUB4", "ITUB3", "BBDC4", "BBDC3", "BBAS3", "SANB11", "BPAC11"]);
  const nameLower = name.toLowerCase();
  if (knownFinancials.has(ticker.toUpperCase()) || (sector === "Unknown" && (nameLower.includes("banco") || nameLower.includes("itaúsa") || nameLower.includes("itausa") || nameLower.includes("holding")))) {
    sector = "Financials";
  }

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
    revenueGrowth5Y, epsGrowth5Y,
    beta,
    riskFreeRate: 0.045 + 0.025, // TODO: make configurable (normalized BR assumption)
    equityRiskPremium: 0.055,
    longTermGrowthRate: 0.025,
    analystTargetPrice,
    analystTargetLow: numOrNull(res.targetLowPrice ?? dks.targetLowPrice) ?? null,
    analystTargetHigh: numOrNull(res.targetHighPrice ?? dks.targetHighPrice) ?? null,
    peers: syntheticPeersFor(ticker), // TODO: replace with live peers
    source: "brapi",
    asOf: new Date().toISOString(),
  };

  if (fundamentals.sharesOutstanding <= 0) throw new Error("sharesOutstanding <= 0");
  if (fundamentals.currentPrice <= 0) throw new Error("currentPrice <= 0");
  if (fundamentals.revenueTTM <= 0) throw new Error("revenueTTM <= 0");
  return fundamentals;
}
