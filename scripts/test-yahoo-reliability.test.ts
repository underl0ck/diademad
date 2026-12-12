import { describe, it, expect } from "vitest";
import { fetchFundamentalsYahoo } from "../src/lib/valuation/sources/yahoo";
import { runAllModels } from "../src/lib/valuation/models";
import { buildConsensus } from "../src/lib/valuation/consensus";

const TICKERS = ["ITSA4", "EMBJ3", "GRND3", "VALE3", "PETR4", "B3SA3"];

const RUN = process.env.YAHOO_RELIABILITY === "1" || process.argv.some((a) => a.includes("test-yahoo-reliability"));
describe.runIf(RUN)("yahoo-finance2 B3 reliability", () => {
  it("fetches fundamentals for B3 benchmark tickers", async () => {
    const rows: Array<Record<string, unknown>> = [];

    for (const ticker of TICKERS) {
      try {
        const f = await fetchFundamentalsYahoo(ticker);
        let consensusValue: number | null = null;
        let applicableCount: number | null = null;
        if (f) {
          const results = runAllModels(f);
          const consensus = buildConsensus(results, f.currentPrice, { sector: f.sector });
          consensusValue = consensus.fairValue;
          applicableCount = consensus.applicableCount;
        }
        const ok = f != null && consensusValue != null;
        rows.push({
          ticker,
          ok,
          source: f?.source ?? null,
          price: f?.currentPrice ?? null,
          consensus: consensusValue,
          applicable: applicableCount,
          fcfHistory5Y: f?.fcfHistory5Y ?? null,
          revenueGrowth5Y: f?.revenueGrowth5Y ?? null,
          epsGrowth5Y: f?.epsGrowth5Y ?? null,
          sector: f?.sector ?? null,
        });
        console.log(
          `[yahoo-reliability] ${ticker}: ${ok ? "OK" : "NULL"}${f ? ` source=${f.source} price=${f.currentPrice} consensus=${consensusValue} applicable=${applicableCount} fcf=${JSON.stringify(f.fcfHistory5Y)}` : ""}`
        );
      } catch (err) {
        rows.push({ ticker, ok: false, error: err instanceof Error ? err.message : String(err) });
        console.log(`[yahoo-reliability] ${ticker}: ERROR ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    console.table(rows);
    const okCount = rows.filter((r) => r.ok).length;
    console.log(`[yahoo-reliability] summary: ${okCount}/${TICKERS.length} succeeded`);
    expect(rows.length).toBe(TICKERS.length);
    expect(okCount).toBe(TICKERS.length);
  }, 120_000);
});
