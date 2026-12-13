import type { Fundamentals, PeerMetrics } from "../types";

const FALLBACK_PEERS: Record<string, readonly string[]> = {
  MSFT: ["GOOGL", "AMZN", "ORCL", "CRM"],
  AAPL: ["MSFT", "GOOGL", "META"],
  NVDA: ["AMD", "AVGO", "INTC"],
  VALE: ["BHP", "RIO", "FCX"],
  VALE3: ["BHP", "RIO", "FCX"],
  PETR4: ["PBR", "SHEL", "XOM"],
  ITUB4: ["BBDC4", "BBAS3", "SANB11"],
};

export function fallbackPeerTickers(ticker: string): readonly string[] {
  const normalizedTicker = ticker.toUpperCase().replace(/\.SA$/i, "");
  return FALLBACK_PEERS[normalizedTicker] ?? [];
}

export async function applyPeerFallback(
  fundamentals: Fundamentals,
  fetchPeers: (tickers: readonly string[]) => Promise<PeerMetrics[]>,
): Promise<Fundamentals> {
  if (fundamentals.peers.length > 0) return fundamentals;
  const tickers = fallbackPeerTickers(fundamentals.ticker);
  if (tickers.length === 0) return fundamentals;

  try {
    const peers = await fetchPeers(tickers);
    return peers.length > 0
      ? { ...fundamentals, peers, peerSource: "yahoo_fallback" }
      : fundamentals;
  } catch (err) {
    console.warn(
      `[valuation] peer fallback failed for ${fundamentals.ticker}:`,
      err instanceof Error ? err.message : String(err),
    );
    return fundamentals;
  }
}
