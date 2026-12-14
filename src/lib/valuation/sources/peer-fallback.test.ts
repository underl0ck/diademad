import { describe, expect, it, vi } from "vitest";
import { ITUB_MOCK } from "../../mock/fundamentals";
import type { PeerMetrics } from "../types";
import { applyPeerFallback, fallbackPeerTickers } from "./peer-fallback";

const peer: PeerMetrics = {
  ticker: "GOOGL",
  sector: "Technology",
  peRatio: 25,
  evToEbitda: 18,
  pbRatio: 6,
  priceToSales: 8,
  evToRevenue: 8,
  evToEbit: 20,
};

describe("peer fallback mappings", () => {
  it.each([
    ["MSFT", ["GOOGL", "AMZN", "ORCL", "CRM"]],
    ["AAPL", ["MSFT", "GOOGL", "META"]],
    ["NVDA", ["AMD", "AVGO", "INTC"]],
    ["VALE", ["BHP", "RIO", "FCX"]],
    ["VALE.SA", ["BHP", "RIO", "FCX"]],
    ["PETR4", ["SHEL", "XOM"]], // PBR is PETR4's own US ADR and is stripped by stripAdrSelfPeer — self-referential peers are excluded.
    ["ITUB4", ["BBDC4", "BBAS3", "SANB11"]],
  ])("returns fallback symbols for %s", (ticker, expected) => {
    expect(fallbackPeerTickers(ticker)).toEqual(expected);
  });

  it("fetches fallback multiples only when the original peer list is empty", async () => {
    const fetchPeers = vi.fn(async () => [peer]);
    const fundamentals = { ...ITUB_MOCK, ticker: "MSFT", peers: [] };

    const result = await applyPeerFallback(fundamentals, fetchPeers);

    expect(fetchPeers).toHaveBeenCalledWith(["GOOGL", "AMZN", "ORCL", "CRM"]);
    expect(result.peers).toEqual([peer]);
    expect(result.peerSource).toBe("yahoo_fallback");
  });

  it("keeps existing peers and does not fetch fallback peers", async () => {
    const fetchPeers = vi.fn(async () => [peer]);
    const fundamentals = { ...ITUB_MOCK, ticker: "MSFT" };

    const result = await applyPeerFallback(fundamentals, fetchPeers);

    expect(fetchPeers).not.toHaveBeenCalled();
    expect(result.peers).toBe(fundamentals.peers);
    expect(result.peerSource).toBeUndefined();
  });

  it("does not fetch for tickers without a fallback mapping", async () => {
    const fetchPeers = vi.fn(async () => [peer]);
    const fundamentals = { ...ITUB_MOCK, ticker: "UNKNOWN", peers: [] };

    const result = await applyPeerFallback(fundamentals, fetchPeers);

    expect(fetchPeers).not.toHaveBeenCalled();
    expect(result.peers).toEqual([]);
  });

  it("getFallbackPeers returns non-empty array for MSFT", () => {
    const peers = fallbackPeerTickers("MSFT");
    expect(peers.length).toBeGreaterThanOrEqual(3);
    expect(peers.length).toBeLessThanOrEqual(5);
  });

  it("getFallbackPeers returns empty array for unknown ticker", () => {
    expect(fallbackPeerTickers("UNKNOWN_TICKER_XYZ")).toEqual([]);
  });

  it("fallback is applied only when peers.length === 0", async () => {
    const fetchPeers = vi.fn(async () => [peer]);
    const fundamentalsWithPeers = { ...ITUB_MOCK, ticker: "MSFT", peers: [peer] };

    const result = await applyPeerFallback(fundamentalsWithPeers, fetchPeers);

    expect(fetchPeers).not.toHaveBeenCalled();
    expect(result.peers).toHaveLength(1);
    expect(result.peerSource).toBeUndefined();
  });
});
