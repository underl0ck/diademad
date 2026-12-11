import { describe, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { runAllModels } from "../src/lib/valuation/models";
import { buildConsensus } from "../src/lib/valuation/consensus";
import { fetchBrapiFundamentals } from "./fetch-brapi";

type FixtureRow = { ticker: string; investingFairValue: number };

function readDotVarsKey(name: string): string | undefined {
  const p = path.resolve(process.cwd(), ".dev.vars");
  if (!fs.existsSync(p)) return undefined;
  const lines = fs.readFileSync(p, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    if (m[1] === name) {
      const v = m[2].replace(/^['"]|['"]$/g, "").trim();
      return v || undefined;
    }
  }
  return undefined;
}

function getApiKey(): string {
  const key = process.env.BRAPI_API_KEY || readDotVarsKey("BRAPI_API_KEY");
  if (!key) throw new Error("BRAPI_API_KEY missing (set env or .dev.vars).");
  return key;
}

// Note: ITSA4 target is a residual-income/book-value proxy (R$13.20, ~1.5x book; DCF invalid for financial holdings).
// EMBJ3 is a direct Investing.com consensus figure. GRND3 is a proxy.
function loadFixture(): FixtureRow[] {
  const p = path.resolve(process.cwd(), "fixtures/investing-fair-values.json");
  if (!fs.existsSync(p)) throw new Error(`Fixture missing: ${p}`);
  const raw = JSON.parse(fs.readFileSync(p, "utf8"));
  if (!Array.isArray(raw)) throw new Error("Fixture must be an array");
  return raw.map((r: any) => ({
    ticker: String(r.ticker).toUpperCase(),
    investingFairValue: Number(r.investingFairValue),
  }));
}

function fmt(n: number, currency = "BRL"): string {
  const prefix = currency === "BRL" ? "R$" : "$";
  return `${prefix}${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function pct(n: number): string {
  return `${(n * 100).toFixed(2)}%`;
}

describe.skipIf(process.env.RUN_BRAPI_INTEGRATION !== "1")("compare fair values vs Investing.com", () => {
  it("prints baseline comparison table (real brapi data required)", async () => {
    const key = getApiKey();
    const fixture = loadFixture();

    const rows: Array<{
      ticker: string;
      name: string;
      currency: string;
      current: number;
      investing: number;
      ours: number | null;
      meanFv: number | null;
      medianFv: number | null;
      deltaPct: number | null;
      applicable: number;
      total: number;
      wacc: number | null;
      dcfFairValue: number | null;
      minFv: number | null;
      maxFv: number | null;
      dispersion: number | null;
      topModels: string;
      weightDist: string;
      na: string[];
      warnings: string[];
    }> = [];

    const payloads: Array<{ ticker: string; fundamentals: unknown; consensus: unknown; results: unknown[] }> = [];

    for (const row of fixture) {
      const ticker = row.ticker;
      const investing = row.investingFairValue;
      if (!ticker || !Number.isFinite(investing) || investing <= 0) {
        throw new Error(`Invalid fixture row: ${JSON.stringify(row)}`);
      }

      console.log(`\nFetching brapi fundamentals for ${ticker}...`);
      const f = await fetchBrapiFundamentals(ticker, key);

      const results = runAllModels(f);
      const consensus = buildConsensus(results, f.currentPrice, { sector: f.sector });
      const analysis = { fundamentals: f, consensus, results };
      payloads.push({ ticker, fundamentals: f, consensus, results });

      const okCount = results.filter((r) => r.status === "ok").length;
      const naReasons = results
        .filter((r): r is Extract<typeof r, { status: "n/a" }> => r.status === "n/a")
        .map((r) => `${r.modelId}:${r.reason}`);
      const topModels = results
        .filter((r): r is Extract<typeof r, { status: "ok" }> => r.status === "ok")
        .sort((a, b) => b.confidence - a.confidence || Math.abs(a.fairValue - f.currentPrice) - Math.abs(b.fairValue - f.currentPrice))
        .slice(0, 3)
        .map((r) => `${r.modelId}:${fmt(r.fairValue, f.currency)}`)
        .join(", ");
      const dcf = results.find((r) => r.modelId === "dcf");
      const wacc = dcf && dcf.status === "ok" ? (dcf.inputs.wacc ?? null) : null;
      const dcfFairValue = dcf && dcf.status === "ok" ? dcf.fairValue : null;
      const okResults = results.filter((r): r is Extract<typeof r, { status: "ok" }> => r.status === "ok");
      const okValues = okResults.map((r) => r.fairValue);
      const minFv = okValues.length ? Math.min(...okValues) : null;
      const maxFv = okValues.length ? Math.max(...okValues) : null;
      const dispersion =
        minFv != null && maxFv != null && consensus.fairValue != null && consensus.fairValue > 0
          ? (maxFv - minFv) / consensus.fairValue
          : null;
      const totalWeight = okResults.reduce((s, r) => s + (r.confidence > 0 ? r.confidence : 0), 0);
      const weightByCategory = okResults.reduce<Record<string, number>>((acc, r) => {
        const w = r.confidence > 0 ? r.confidence : 0;
        acc[r.category] = (acc[r.category] ?? 0) + w;
        return acc;
      }, {});
      const weightDist = totalWeight > 0
        ? ["cash_flow", "multiple", "dividend", "earnings", "asset", "market"]
            .filter((cat) => (weightByCategory[cat] ?? 0) > 0)
            .map((cat) => `${cat}:${(((weightByCategory[cat] ?? 0) / totalWeight) * 100).toFixed(0)}%`)
            .join(" ")
        : "-";

      rows.push({
        ticker,
        name: f.name,
        currency: f.currency,
        current: f.currentPrice,
        investing,
        ours: consensus.fairValue,
        meanFv: consensus.mean,
        medianFv: consensus.median,
        deltaPct: consensus.fairValue == null ? null : (consensus.fairValue - investing) / investing,
        applicable: consensus.applicableCount ?? okCount,
        total: consensus.totalCount ?? consensus.totalModels,
        wacc,
        dcfFairValue,
        minFv,
        maxFv,
        dispersion,
        topModels,
        weightDist,
        na: naReasons,
        warnings: consensus.warnings ?? [],
      });
    }

    const outDir = path.resolve(process.cwd(), "scripts/output");
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, "baseline-results.json");
    fs.writeFileSync(outPath, JSON.stringify(payloads, null, 2));
    console.log(`\nWrote diagnostic payload: ${outPath}`);

    console.log("\n# Fair value comparison (brapi -> our engine) vs Investing.com\n");
    console.log("| Ticker | Name | Current (BRL) | Investing FV (BRL) | Our FV (weighted mean) | Mean FV | Median FV | Delta (ours vs Investing) | Applicable/Total | WACC (DCF) | DCF FV | Min FV | Max FV | Dispersion | Top Models | Weight Distribution | N/A reasons | Warnings |");
    console.log("|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|---|---|");
    for (const r of rows) {
      const na = (r.na ?? []).join("; ") || "-";
      const warnings = (r.warnings ?? []).join("; ") || "-";
      const wacc = r.wacc == null ? "N/A" : `${(r.wacc * 100).toFixed(2)}%`;
      const dcfFv = r.dcfFairValue == null ? "N/A" : fmt(r.dcfFairValue, r.currency);
      const minFv = r.minFv == null ? "N/A" : fmt(r.minFv, r.currency);
      const maxFv = r.maxFv == null ? "N/A" : fmt(r.maxFv, r.currency);
      const dispersion = r.dispersion == null ? "N/A" : `${(r.dispersion * 100).toFixed(2)}%`;
      const meanFv = r.meanFv == null ? "N/A" : fmt(r.meanFv, r.currency);
      const medianFv = r.medianFv == null ? "N/A" : fmt(r.medianFv, r.currency);
      console.log(
        `| ${r.ticker} | ${r.name} | ${fmt(r.current, r.currency)} | ${fmt(r.investing, r.currency)} | ${r.ours == null ? "N/A" : fmt(r.ours, r.currency)} | ${meanFv} | ${medianFv} | ${r.deltaPct == null ? "N/A" : pct(r.deltaPct)} | ${r.applicable}/${r.total} | ${wacc} | ${dcfFv} | ${minFv} | ${maxFv} | ${dispersion} | ${r.topModels || "-"} | ${r.weightDist || "-"} | ${na} | ${warnings} |`,
      );
    }

    console.log("\n## Excluded models");
    for (const r of rows) {
      const excluded = (r.na ?? []).length > 0 ? (r.na ?? []).join(", ") : "none";
      console.log(`- ${r.ticker}: ${excluded}`);
    }

    const deltas = rows.map((r) => r.deltaPct).filter((d): d is number => d != null);
    if (deltas.length > 0) {
      const avg = deltas.reduce((a, b) => a + b, 0) / deltas.length;
      const sorted = [...deltas].sort((a, b) => a - b);
      const median = sorted[Math.floor(sorted.length / 2)];
      console.log(`\nSummary: avg delta=${pct(avg)} | median delta=${pct(median)} | tickers=${rows.length} | with_fv=${deltas.length}`);
    } else {
      console.log("\nSummary: no consensus FV produced for any ticker.");
    }

    console.log("\nNotes:");
    console.log("- This is a baseline diagnostic only. No model tuning was applied.");
    console.log("- Fundamentals source: brapi.dev (B3). Investing.com values are from fixtures/investing-fair-values.json.");
    console.log("- ITSA4 and GRND3 fixture values are proxies; EMBJ3 is a direct Investing.com consensus figure.");
  }, 300_000);
});
