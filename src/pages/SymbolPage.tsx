import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ApiError, fetchValuation } from "../lib/api";
import { healthScore } from "../lib/valuation/scoring";
import { PriceChart } from "../components/PriceChart";
import { HealthScoreCard } from "../components/HealthScoreCard";
import { ConsensusCard } from "../components/ConsensusCard";
import { ModelTable } from "../components/ModelTable";
import { TechnicalPanel } from "../components/TechnicalPanel";
import { WatchStar } from "../components/WatchStar";
import { computeTechnicals } from "../lib/technical/indicators";
import { fmtCurrency } from "../lib/format";
import type { PriceSeries } from "../lib/valuation/types";

export default function SymbolPage() {
  const { ticker = "" } = useParams();
  const upper = ticker.toUpperCase();
  const valuation = useQuery({
    queryKey: ["valuation", upper],
    queryFn: () => fetchValuation(upper),
    retry: (failureCount, error) =>
      !(error instanceof ApiError && (error.status === 400 || error.status === 404)) && failureCount < 2,
  });

  const data = valuation.data;
  const series = useMemo<PriceSeries | null>(() => {
    if (!data) return null;
    // No live price-history endpoint wired yet; show a flat series anchored to current price.
    const price = data.fundamentals.currentPrice;
    const points = Array.from({ length: 52 }, (_, i) => {
      const d = new Date(data.fundamentals.asOf);
      d.setDate(d.getDate() - (51 - i) * 7);
      const date = d.toISOString().slice(0, 10);
      return { date, open: price, high: price, low: price, close: price, volume: 0 };
    });
    return { ticker: data.ticker, points, asOf: data.fundamentals.asOf, source: data.fundamentals.source };
  }, [data]);

  const health = useMemo(() => (data && series ? healthScore(data.fundamentals, series) : null), [data, series]);

  if (valuation.isLoading) {
    return <Centered><span className="text-gray-400">Loading…</span></Centered>;
  }

  if (valuation.isError) {
    const status = valuation.error instanceof ApiError ? valuation.error.status : null;
    const unsupported = status === 400 || status === 404;
    return (
      <Centered>
        <div className="max-w-md space-y-3 text-center">
          <p className="text-lg font-medium text-gray-100">{upper || "Symbol"}</p>
          <p className="text-sm text-gray-300">
            {unsupported ? "Data unavailable for this ticker." : `Failed to load ${upper}.`}
          </p>
          <p className="text-xs text-gray-500">
            {unsupported
              ? "Live valuation currently supports B3 (Brazil) tickers only. US/global coverage is not wired."
              : String(valuation.error)}
          </p>
          <Link to="/" className="inline-block text-xs text-gray-400 underline hover:text-gray-200">Back</Link>
        </div>
      </Centered>
    );
  }

  if (!data || !series || !health) {
    return <Centered><span className="text-gray-400">Loading…</span></Centered>;
  }

  const f = data.fundamentals;
  const { consensus, results } = data;

  return (
    <div className="min-h-screen">
      <header className="border-b border-gray-800">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-lg font-semibold tracking-tight hover:text-gray-300">
            diademad
          </Link>
          <div className="flex items-center gap-3 text-xs">
            <WatchStar ticker={f.ticker} />
            <span className="rounded bg-gray-800 px-2 py-1 uppercase tracking-wide text-gray-400">
              {f.source}
            </span>
            <span className="text-gray-500">{new Date(f.asOf).toLocaleString()}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-sm text-gray-400">{f.name}</div>
            <div className="flex items-baseline gap-3">
              <h1 className="text-4xl font-semibold tracking-tight">{f.ticker}</h1>
              <span className="text-sm text-gray-500">{f.sector}</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-semibold">{fmtCurrency(f.currentPrice)}</div>
            <div className="text-sm text-gray-500">Live fundamentals</div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card title="Price vs. consensus fair value" subtitle="Price history not wired (flat placeholder)">
              <PriceChart series={series} fairValue={consensus.fairValue} />
            </Card>
            <Card
              title="Valuation models"
              subtitle={`${consensus.applicableCount} of ${consensus.totalCount} applicable`}
            >
              <ModelTable results={results} currentPrice={f.currentPrice} />
            </Card>
            <Card title="Technical indicators" subtitle="unavailable (price history not wired)">
              <TechnicalPanel t={computeTechnicals(series.points.map((p) => p.close))} />
            </Card>
          </div>
          <div className="space-y-6">
            <ConsensusCard consensus={consensus} currentPrice={f.currentPrice} />
            <HealthScoreCard health={health} />
          </div>
        </div>
      </main>
    </div>
  );
}

function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="flex items-baseline justify-between border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">{title}</h2>
        {subtitle && <span className="text-xs text-gray-500">{subtitle}</span>}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center px-6">{children}</div>;
}
