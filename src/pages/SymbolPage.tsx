import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ApiError, fetchValuation, useSymbolData } from "../lib/api";
import { analyze } from "../lib/valuation/analyze";
import { healthScore } from "../lib/valuation/scoring";
import { PriceChart } from "../components/PriceChart";
import { HealthScoreCard } from "../components/HealthScoreCard";
import { ConsensusCard } from "../components/ConsensusCard";
import { ModelTable } from "../components/ModelTable";
import { TechnicalPanel } from "../components/TechnicalPanel";
import { WatchStar } from "../components/WatchStar";
import { computeTechnicals } from "../lib/technical/indicators";
import { fmtCurrency, fmtPct } from "../lib/format";

export default function SymbolPage() {
  const { ticker = "" } = useParams();
  const upper = ticker.toUpperCase();
  const valuation = useQuery({
    queryKey: ["valuation", upper],
    queryFn: () => fetchValuation(upper),
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status === 400) && failureCount < 2,
  });
  const { quote, fundamentals: fallbackFundamentals, series, isLoading, error } =
    useSymbolData(upper, valuation.isError);
  const liveValuation = valuation.data;
  const displayedFundamentals = liveValuation?.fundamentals ?? fallbackFundamentals;

  const fallbackAnalysis = useMemo(
    () => (!liveValuation && fallbackFundamentals && series ? analyze(fallbackFundamentals, series) : null),
    [liveValuation, fallbackFundamentals, series],
  );
  const results = liveValuation?.results ?? fallbackAnalysis?.results;
  const consensus = liveValuation?.consensus ?? fallbackAnalysis?.consensus;
  const health = useMemo(
    () => (displayedFundamentals && series ? healthScore(displayedFundamentals, series) : null),
    [displayedFundamentals, series],
  );
  const b3OnlyNotice = valuation.error instanceof ApiError && valuation.error.status === 400;

  if (valuation.isLoading || isLoading) {
    return <Centered><span className="text-gray-400">Loading…</span></Centered>;
  }
  if (error) {
    return (
      <Centered>
        <p className="text-bear">Failed to load {upper}.</p>
        <p className="mt-1 text-xs text-gray-500">{String(error)}</p>
      </Centered>
    );
  }
  if (
    !displayedFundamentals ||
    !series ||
    !results ||
    !consensus ||
    !health ||
    (!liveValuation && !quote)
  ) {
    return <Centered><span className="text-gray-400">Loading…</span></Centered>;
  }

  const currentPrice = liveValuation?.fundamentals.currentPrice ?? quote?.price ?? displayedFundamentals.currentPrice;
  const changeTone = quote && quote.change >= 0 ? "text-bull" : "text-bear";

  return (
    <div className="min-h-screen">
      <header className="border-b border-gray-800">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-lg font-semibold tracking-tight hover:text-gray-300">
            diademad
          </Link>
          <div className="flex items-center gap-3 text-xs">
            <WatchStar ticker={displayedFundamentals.ticker} />
            <span className="rounded bg-gray-800 px-2 py-1 uppercase tracking-wide text-gray-400">
              {liveValuation?.fundamentals.source ?? quote?.source ?? displayedFundamentals.source}
            </span>
            <span className="text-gray-500">
              {new Date(liveValuation?.fundamentals.asOf ?? quote?.asOf ?? displayedFundamentals.asOf).toLocaleString()}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-sm text-gray-400">{displayedFundamentals.name}</div>
            <div className="flex items-baseline gap-3">
              <h1 className="text-4xl font-semibold tracking-tight">{displayedFundamentals.ticker}</h1>
              <span className="text-sm text-gray-500">{displayedFundamentals.sector}</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-semibold">{fmtCurrency(currentPrice)}</div>
            {liveValuation ? (
              <div className="text-sm text-gray-500">Live fundamentals</div>
            ) : quote && (
              <div className={`text-sm ${changeTone}`}>
                {quote.change >= 0 ? "+" : ""}{fmtCurrency(quote.change)} ({fmtPct(quote.changePercent, 2)})
              </div>
            )}
          </div>
        </div>

        {b3OnlyNotice && (
          <p className="mb-6 rounded border border-gray-800 bg-gray-900/50 px-4 py-3 text-sm text-gray-400">
            Live valuation currently supports B3 (Brazil) stocks only.
          </p>
        )}

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <Card title="Price vs. consensus fair value" subtitle="5 years, weekly">
              <PriceChart series={series} fairValue={consensus.fairValue} />
            </Card>
            <Card
              title="Valuation models"
              subtitle={`${consensus.applicableCount} of ${consensus.totalCount} applicable`}
            >
              <ModelTable results={results} currentPrice={displayedFundamentals.currentPrice} />
            </Card>
            <Card title="Technical indicators" subtitle="client-side, last bar">
              <TechnicalPanel t={computeTechnicals(series.points.map((p) => p.close))} />
            </Card>
          </div>
          <div className="space-y-6">
            <ConsensusCard
              consensus={consensus}
              currentPrice={displayedFundamentals.currentPrice}
            />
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
  return <div className="flex min-h-screen items-center justify-center">{children}</div>;
}
