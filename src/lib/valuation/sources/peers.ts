import type { PeerMetrics } from "../types";

type Peer = {
  ticker: string;
  sector: string;
  pe: number;
  evEbitda: number;
  pb: number;
  ps: number;
  evRev: number;
  evEbit: number;
};

const sets: Record<string, Peer[]> = {
  ITSA4: [
    { ticker: "ITUB4", sector: "Financials", pe: 9.5, evEbitda: 7.0, pb: 1.6, ps: 2.2, evRev: 2.8, evEbit: 9.0 },
    { ticker: "BBDC4", sector: "Financials", pe: 8.0, evEbitda: 6.5, pb: 1.0, ps: 1.8, evRev: 2.2, evEbit: 8.0 },
    { ticker: "BBAS3", sector: "Financials", pe: 5.5, evEbitda: 5.5, pb: 0.9, ps: 1.2, evRev: 1.8, evEbit: 7.0 },
    { ticker: "SANB11", sector: "Financials", pe: 9.0, evEbitda: 7.5, pb: 1.2, ps: 2.0, evRev: 2.5, evEbit: 9.5 },
  ],
  ITUB4: [
    { ticker: "BBDC4", sector: "Financials", pe: 8.0, evEbitda: 6.5, pb: 1.0, ps: 1.8, evRev: 2.2, evEbit: 8.0 },
    { ticker: "BBAS3", sector: "Financials", pe: 5.5, evEbitda: 5.5, pb: 0.9, ps: 1.2, evRev: 1.8, evEbit: 7.0 },
    { ticker: "SANB11", sector: "Financials", pe: 9.0, evEbitda: 7.5, pb: 1.2, ps: 2.0, evRev: 2.5, evEbit: 9.5 },
  ],
  BBDC4: [
    { ticker: "ITUB4", sector: "Financials", pe: 9.5, evEbitda: 7.0, pb: 1.6, ps: 2.2, evRev: 2.8, evEbit: 9.0 },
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
  // USD-listed Energy/Materials peer multiples from Yahoo Finance, as of 2026-12-12.
  PETR3: [
    { ticker: "XOM", sector: "Energy", pe: 15.69, evEbitda: 8.79, pb: 2.34, ps: 1.60, evRev: 1.77, evEbit: 13.72 },
    { ticker: "CVX", sector: "Energy", pe: 14.55, evEbitda: 7.51, pb: 1.99, ps: 1.70, evRev: 1.92, evEbit: 12.77 },
    { ticker: "SHEL", sector: "Energy", pe: 7.99, evEbitda: 4.75, pb: 1.34, ps: 0.81, evRev: 1.00, evEbit: 6.55 },
    { ticker: "BP", sector: "Energy", pe: 20.38, evEbitda: 10.67, pb: 6.97, ps: 0.46, evRev: 2.14, evEbit: 15.94 },
  ],
  PETR4: [
    { ticker: "XOM", sector: "Energy", pe: 15.69, evEbitda: 8.79, pb: 2.34, ps: 1.60, evRev: 1.77, evEbit: 13.72 },
    { ticker: "CVX", sector: "Energy", pe: 14.55, evEbitda: 7.51, pb: 1.99, ps: 1.70, evRev: 1.92, evEbit: 12.77 },
    { ticker: "SHEL", sector: "Energy", pe: 7.99, evEbitda: 4.75, pb: 1.34, ps: 0.81, evRev: 1.00, evEbit: 6.55 },
    { ticker: "BP", sector: "Energy", pe: 20.38, evEbitda: 10.67, pb: 6.97, ps: 0.46, evRev: 2.14, evEbit: 15.94 },
  ],
  VALE3: [
    { ticker: "RIO", sector: "Materials", pe: 10.71, evEbitda: 6.41, pb: 1.96, ps: 2.08, evRev: 2.38, evEbit: 8.91 },
    { ticker: "BHP", sector: "Materials", pe: 19.77, evEbitda: 6.78, pb: 3.69, ps: 3.20, evRev: 3.45, evEbit: 8.20 },
    { ticker: "FCX", sector: "Materials", pe: 21.45, evEbitda: 9.27, pb: 3.49, ps: 2.77, evRev: 3.49, evEbit: 12.21 },
    { ticker: "AA", sector: "Materials", pe: 6.29, evEbitda: 3.37, pb: 1.14, ps: 0.66, evRev: 0.67, evEbit: 4.41 },
  ],
};

export function syntheticPeersFor(ticker: string): PeerMetrics[] {
  return (sets[ticker.toUpperCase()] ?? []).map((peer) => ({
    ticker: peer.ticker,
    sector: peer.sector,
    peRatio: peer.pe,
    evToEbitda: peer.evEbitda,
    pbRatio: peer.pb,
    priceToSales: peer.ps,
    evToRevenue: peer.evRev,
    evToEbit: peer.evEbit,
  }));
}
