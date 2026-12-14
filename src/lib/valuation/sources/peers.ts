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

// USD-listed Technology peer multiples from Yahoo Finance, as of 2026-12-13.
const TECH_PEERS: Peer[] = [
  { ticker: "AAPL", sector: "Technology", pe: 37.71, evEbitda: 28.92, pb: 43.91, ps: 10.28, evRev: 10.36, evEbit: 31.38 },
  { ticker: "MSFT", sector: "Technology", pe: 23.91, evEbitda: 16.22, pb: 6.94, ps: 9.43, evRev: 9.63, evEbit: 20.44 },
  { ticker: "GOOGL", sector: "Communication Services", pe: 14.04, evEbitda: 17.30, pb: 5.01, ps: 7.02, evRev: 6.81, evEbit: 20.44 },
  { ticker: "AMD", sector: "Technology", pe: 92.37, evEbitda: 61.27, pb: 10.08, ps: 15.31, evRev: 15.03, evEbit: 84.32 },
  { ticker: "AVGO", sector: "Technology", pe: 37.68, evEbitda: 26.69, pb: 14.90, ps: 15.72, evRev: 16.00, evEbit: 30.93 },
];

// Known B3 ticker → US ADR pairs. A peer set must never include the target's own ADR.
const ADR_PAIRS: Record<string, string> = {
  EMBJ3: "ERJ",
  PETR3: "PBR",
  PETR4: "PBR",
  VALE3: "VALE",
  ITUB4: "ITUB",
  ABEV3: "ABEV",
  GGBR4: "GGB",
};

function stripAdrSelfPeer(ticker: string, peers: Peer[]): Peer[] {
  const twin = ADR_PAIRS[ticker.toUpperCase()];
  if (!twin) return peers;
  return peers.filter((p) => p.ticker.toUpperCase() !== twin);
}

const sets: Record<string, Peer[]> = {
  NVDA: TECH_PEERS,
  AMD: TECH_PEERS,
  INTC: TECH_PEERS,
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
  // USD-listed Energy/Materials/Industrials peer multiples from Yahoo Finance, as of 2026-12-12.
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
  WEGE3: [
    { ticker: "CAT", sector: "Industrials", pe: 20.80, evEbitda: 16.56, pb: 11.29, ps: 3.12, evRev: 3.61, evEbit: 19.24 },
    { ticker: "DE", sector: "Industrials", pe: 36.06, evEbitda: 25.34, pb: 6.01, ps: 3.56, evRev: 4.76, evEbit: 34.41 },
    { ticker: "ETN", sector: "Industrials", pe: 32.00, evEbitda: 20.47, pb: 5.93, ps: 3.89, evRev: 4.52, evEbit: 25.48 },
    { ticker: "HON", sector: "Industrials", pe: 11.29, evEbitda: 9.25, pb: 3.22, ps: 1.92, evRev: 2.21, evEbit: 10.90 },
  ],
  EMBR3: [
    { ticker: "CAT", sector: "Industrials", pe: 20.80, evEbitda: 16.56, pb: 11.29, ps: 3.12, evRev: 3.61, evEbit: 19.24 },
    { ticker: "DE", sector: "Industrials", pe: 36.06, evEbitda: 25.34, pb: 6.01, ps: 3.56, evRev: 4.76, evEbit: 34.41 },
    { ticker: "ETN", sector: "Industrials", pe: 32.00, evEbitda: 20.47, pb: 5.93, ps: 3.89, evRev: 4.52, evEbit: 25.48 },
    { ticker: "HON", sector: "Industrials", pe: 11.29, evEbitda: 9.25, pb: 3.22, ps: 1.92, evRev: 2.21, evEbit: 10.90 },
  ],
  RAIL3: [
    { ticker: "CAT", sector: "Industrials", pe: 20.80, evEbitda: 16.56, pb: 11.29, ps: 3.12, evRev: 3.61, evEbit: 19.24 },
    { ticker: "DE", sector: "Industrials", pe: 36.06, evEbitda: 25.34, pb: 6.01, ps: 3.56, evRev: 4.76, evEbit: 34.41 },
    { ticker: "ETN", sector: "Industrials", pe: 32.00, evEbitda: 20.47, pb: 5.93, ps: 3.89, evRev: 4.52, evEbit: 25.48 },
    { ticker: "HON", sector: "Industrials", pe: 11.29, evEbitda: 9.25, pb: 3.22, ps: 1.92, evRev: 2.21, evEbit: 10.90 },
  ],
};

export function syntheticPeersFor(ticker: string): PeerMetrics[] {
  const peers = stripAdrSelfPeer(ticker, sets[ticker.toUpperCase()] ?? []);
  return peers.map((peer) => ({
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
