import { describe, expect, it } from "vitest";
import { syntheticPeersFor } from "./peers";

describe("syntheticPeersFor", () => {
  it.each([
    ["PETR3", ["XOM", "CVX", "SHEL", "BP"]],
    ["PETR4", ["XOM", "CVX", "SHEL", "BP"]],
    ["VALE3", ["RIO", "BHP", "FCX", "AA"]],
    ["WEGE3", ["CAT", "DE", "ETN", "HON"]],
    ["EMBR3", ["CAT", "DE", "ETN", "HON"]],
    ["RAIL3", ["CAT", "DE", "ETN", "HON"]],
    ["NVDA", ["AAPL", "MSFT", "GOOGL", "AMD", "AVGO"]],
    ["AMD", ["AAPL", "MSFT", "GOOGL", "AMD", "AVGO"]],
    ["INTC", ["AAPL", "MSFT", "GOOGL", "AMD", "AVGO"]],
  ])("maps %s to its peer group", (ticker, expected) => {
    const peers = syntheticPeersFor(ticker);
    expect(peers.map((peer) => peer.ticker)).toEqual(expected);
    const multiples = peers.flatMap((peer) => [
      peer.peRatio,
      peer.evToEbitda,
      peer.pbRatio,
      peer.priceToSales,
      peer.evToRevenue,
      peer.evToEbit,
    ]);
    expect(multiples.every((multiple) => typeof multiple === "number" && Number.isFinite(multiple))).toBe(true);
  });

  it.each(["ITUB4", "BBDC4"])("has a peer mapping for %s", (ticker) => {
    expect(syntheticPeersFor(ticker).length).toBeGreaterThan(0);
  });

  it("uses the sourced AAPL multiples for US tech peers", () => {
    expect(syntheticPeersFor("NVDA")[0]).toMatchObject({
      ticker: "AAPL",
      peRatio: 37.71,
      evToEbitda: 28.92,
      pbRatio: 43.91,
    });
  });

  it("uses the sourced XOM multiples", () => {
    expect(syntheticPeersFor("PETR3")[0]).toMatchObject({
      ticker: "XOM",
      peRatio: 15.69,
      evToEbitda: 8.79,
      pbRatio: 2.34,
    });
  });
});
