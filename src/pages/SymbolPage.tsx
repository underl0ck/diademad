import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ApiError, fetchPriceSeries, fetchValuation } from "../lib/api";
import { healthScore } from "../lib/valuation/scoring";
import { headlineDecision } from "../lib/headline";
import { PriceChart } from "../components/PriceChart";
import { HealthScoreCard } from "../components/HealthScoreCard";
import { ConsensusCard } from "../components/ConsensusCard";
import { ModelTable } from "../components/ModelTable";
import { FamilyOverview } from "../components/FamilyOverview";
import { ModeToggle } from "../components/ModeToggle";
import { ConsumerConsensusCard } from "../components/ConsumerConsensusCard";
import { WatchStar } from "../components/WatchStar";
import { useAppMode } from "../lib/app-mode";
import { fmtCurrency, fmtPct, fmtInput } from "../lib/format";
import { freshnessLine } from "../lib/freshness";
import { rangeBarGeometry } from "../lib/rangeBar";
import { RangeBar } from "../components/RangeBar";
import { WhyLine } from "../components/WhyLine";

export default function SymbolPage() {
  const { ticker = "" } = useParams();
  const upper = ticker.toUpperCase();
  const { isPro } = useAppMode();
  const valuation = useQuery({
    queryKey: ["valuation", upper],
    queryFn: () => fetchValuation(upper),
    retry: (failureCount, error) =>
      !(error instanceof ApiError && [301, 400, 404, 422].includes(error.status)) && failureCount < 2,
  });

  const data = valuation.data;
  const priceHistory = useQuery({
    queryKey: ["series", upper],
    queryFn: () => fetchPriceSeries(upper),
    enabled: !!data,
    retry: (failureCount, error) =>
      !(error instanceof ApiError && (error.status === 400 || error.status === 404)) && failureCount < 2,
  });
  const series = priceHistory.data ?? null;

  const health = useMemo(() => (data && series ? healthScore(data.fundamentals, series) : null), [data, series]);

  if (valuation.isLoading) {
    return <Centered><span className="text-gray-400">Loading…</span></Centered>;
  }

  if (valuation.isError) {
    const status = valuation.error instanceof ApiError ? valuation.error.status : null;
    const code = valuation.error instanceof ApiError ? valuation.error.code : undefined;
    const replacement = valuation.error instanceof ApiError ? valuation.error.replacement : undefined;
    const unsupportedMarket = status === 400 && code === "unsupported_market";
    const unavailable = status === 400 || status === 404 || status === 422;
    const deprecated = status === 301 && code === "ticker_deprecated";
    return (
      <Centered>
        <div className="max-w-md space-y-3 text-center">
          <p className="text-lg font-medium text-gray-100">{upper || "Symbol"}</p>
          {deprecated && replacement ? (
            <>
              <p className="text-sm text-amber-400">{upper} was renamed to {replacement}.</p>
              <Link
                to={`/symbol/${replacement}`}
                className="inline-block rounded border border-amber-500/50 bg-amber-950/20 px-3 py-1 text-xs text-amber-300 transition-colors duration-150 hover:bg-amber-900/30"
              >
                View {replacement}
              </Link>
            </>
          ) : (
            <p className="text-sm text-gray-300">
              {status === 422
                ? "Insufficient comparable valuation data for this BDR."
                : unsupportedMarket
                ? "This market is not supported."
                : unavailable ? "Data unavailable for this ticker." : `Failed to load ${upper}.`}
            </p>
          )}
          <p className="text-xs text-gray-500">
            {deprecated && replacement
              ? `The old ticker ${upper} is no longer active.`
              : status === 422
              ? "At least one valid P/E, P/B, or analyst target model is required."
              : unsupportedMarket
              ? "Live valuation currently supports B3 (Brazil) tickers only. US/global coverage is not wired."
              : String(valuation.error)}
          </p>
          <Link to="/" className="inline-block text-xs text-gray-400 underline transition-colors duration-150 hover:text-gray-200">Back</Link>
        </div>
      </Centered>
    );
  }

  if (priceHistory.isError) {
    return (
      <Centered>
        <div className="max-w-md space-y-3 text-center">
          <p className="text-lg font-medium text-gray-100">{upper || "Symbol"}</p>
          <p className="text-sm text-gray-300">Price history unavailable for this ticker.</p>
          <Link to="/" className="inline-block text-xs text-gray-400 underline transition-colors duration-150 hover:text-gray-200">Back</Link>
        </div>
      </Centered>
    );
  }

  if (!data || !series || !health) {
    return <Centered><span className="text-gray-400">Loading…</span></Centered>;
  }

  const f = data.fundamentals;
  const { consensus, results } = data;
  const intrinsicTotal = results.filter((result) => result.category !== "market").length;
  const hasAnalystBenchmark = results.some((result) => result.category === "market");
  const hasIntrinsic = consensus.intrinsicFairValue !== null && consensus.intrinsicFairValue > 0;
  const severeMismatch = consensus.currencyMismatchSevere;
  const headline = headlineDecision(consensus, f.currentPrice);
  const withheld = headline.status === "withheld";
  const upside = consensus.varianceVsPrice >= 0;

  return (
    <div className="min-h-screen">
      <header className="border-b border-gray-800">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <Link to="/" className="text-lg font-semibold tracking-tight transition-colors duration-150 hover:text-gray-300">
            diademad
          </Link>
          <div className="flex items-center gap-2 text-xs">
            <WatchStar ticker={f.ticker} />
            <span className="hidden sm:inline rounded bg-gray-800 px-2 py-1 uppercase tracking-wide text-gray-400">
              {f.source}
            </span>
            <span className="hidden sm:inline text-gray-500">
              {new Date(f.asOf).toLocaleString()}
            </span>
            <ModeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="mb-8">
          <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="text-gray-400">{f.name}</span>
            <span className="text-gray-600">·</span>
            <span className="font-mono text-gray-300">{f.ticker}</span>
            <span className="text-gray-600">·</span>
            <span className="text-gray-500">{f.sector}</span>
            <span className="text-gray-600">·</span>
            <span className="font-mono text-gray-500" title="Trading currency">{f.currency}</span>
          </div>
          <h1 className="font-semibold tracking-tight text-[clamp(1.75rem,5.5vw,3.5rem)]">
            <span className="mr-2 text-[clamp(1rem,4vw,1.5rem)] font-normal text-gray-400">
              Intrinsic Fair Value:
            </span>
            {severeMismatch && !hasIntrinsic ? (
              <span className="text-amber-300">Valuation unavailable</span>
            ) : withheld ? (
              <>
                <span className="text-gray-400">Fair value withheld</span>
                <span className="ml-2 text-xs text-gray-500">
                  ({headline.reasonText})
                </span>
              </>
            ) : hasIntrinsic ? (
              <>
                {fmtCurrency(consensus.intrinsicFairValue!, f.currency)}
                {consensus.modelAgreement !== "High" && (
                  <span className="ml-2 align-baseline text-sm font-normal text-gray-500">
                    · {consensus.modelAgreement} agreement
                  </span>
                )}
              </>
            ) : "N/A"}
          </h1>
          <Link to="/methodology" className="mt-1 inline-block text-xs text-gray-500 transition-colors duration-150 hover:text-gray-300">
            How we calculate this →
          </Link>
          {severeMismatch && !hasIntrinsic && (
            <p className="mt-2 text-sm text-amber-300/90">
              Currency data mismatch detected — cannot compute reliably
            </p>
          )}
          {severeMismatch && hasIntrinsic && (
            <p className="mt-2 text-sm text-amber-300/90">
              Based on {consensus.applicableCount} applicable models (currency mismatch excluded)
            </p>
          )}
          <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
            <span className="text-xs text-gray-500">
              Current market price{" "}
              <span className="font-mono text-gray-300">{fmtCurrency(f.currentPrice, f.currency)}</span>
            </span>
            {hasIntrinsic && !withheld && (
              <span className={headline.tone === "neutral" ? "text-gray-500" : headline.tone === "bull" ? "text-bull" : "text-bear"}>
                {upside ? "Implied upside" : "Implied downside"} {fmtPct(Math.abs(consensus.varianceVsPrice), 2, f.currency)}
              </span>
            )}
            {!isPro && consensus.marketExpectations != null && (
              <span className="text-gray-400">
                Market expectations (analysts){" "}
                <span className="font-mono text-gray-100">
                  {fmtCurrency(consensus.marketExpectations, f.currency)}
                </span>
              </span>
            )}
          </div>
          {!isPro && consensus.marketExpectations != null && (
            <p className="mt-1 max-w-3xl text-xs text-gray-500">
              Market expectations reflect analyst consensus and may include future growth not yet in historical cash flows. This is excluded from intrinsic valuation.
            </p>
          )}
          {f.dataWarnings && f.dataWarnings.length > 0 && (
            <div className="mt-3 rounded border border-amber-900/50 bg-amber-950/20 px-3 py-2 text-xs text-amber-300">
              Data warning:{" "}
              {f.dataWarnings
                .map((warning) => {
                  if (warning === "share_count_reconciled") {
                    const rec = f.shareCountReconciliation;
                    if (!rec) return "share count reconciled to market cap";
                    return `share count reconciled from ${fmtInput(rec.original)} to ${fmtInput(rec.adjusted)} (${fmtPct(rec.percentChange / 100, 1, f.currency)}) to match market cap`;
                  }
                  if (warning === "eps_ttm_divergent" && f.epsDivergence) {
                    const div = f.epsDivergence;
                    return `EPS TTM ${fmtCurrency(div.epsTTM, f.currency)} vs NI/shares ${fmtCurrency(div.impliedEps, f.currency)} (${div.ratio.toFixed(2)}x)`;
                  }
                  return warning;
                })
                .join(", ")}
            </div>
          )}
          {!withheld && (
            <div className="mt-4 space-y-2">
              <RangeBar
                geometry={rangeBarGeometry(
                  consensus.familyMedians,
                  consensus.intrinsicFairValue,
                  f.currentPrice,
                  f.currency,
                )!}
                currency={f.currency}
                modelAgreement={consensus.modelAgreement}
              />
              <WhyLine familyMedians={consensus.familyMedians} currency={f.currency} />
              <p className="text-[10px] text-gray-500">
                {freshnessLine(f.asOf, f.assumptions?.riskFreeRateAsOf ?? null).text ?? ""}
              </p>
            </div>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          {isPro ? (
            <>
              <div className="min-w-0 space-y-6 lg:order-2">
                <ConsensusCard consensus={consensus} currentPrice={f.currentPrice} currency={f.currency} sector={f.sector} />
                <HealthScoreCard health={health} sector={f.sector} />
              </div>
              <div className="min-w-0 space-y-6 lg:col-span-2 lg:order-1">
                <Card title="Price vs. intrinsic fair value" subtitle="5 years of weekly prices">
                  <PriceChart
                    series={series}
                    fairValue={withheld ? null : consensus.intrinsicFairValue}
                    fairValueHistory={withheld ? [] : series.fairValueHistory}
                    currency={f.currency}
                    modelAgreement={consensus.modelAgreement}
                  />
                </Card>
                <Card
                  title="Valuation models"
                  subtitle={`${consensus.applicableCount} of ${intrinsicTotal} intrinsic models${hasAnalystBenchmark ? " · 1 analyst benchmark excluded from intrinsic value" : ""}`}
                >
                  <ModelTable
                    results={results}
                    currentPrice={f.currentPrice}
                    currency={f.currency}
                    peerSource={f.peerSource}
                    assumptions={f.assumptions}
                    familyMedians={consensus.familyMedians}
                  />
                </Card>
              </div>
            </>
          ) : (
            <>
              <div className="min-w-0 space-y-6 lg:col-span-2">
                <Card title="Price vs. intrinsic fair value" subtitle="5 years of weekly prices">
                  <PriceChart
                    series={series}
                    fairValue={withheld ? null : consensus.intrinsicFairValue}
                    fairValueHistory={withheld ? [] : series.fairValueHistory}
                    currency={f.currency}
                    modelAgreement={consensus.modelAgreement}
                  />
                </Card>
                <Card title="Valuation families" subtitle="Equal-weighted family medians">
                  <FamilyOverview consensus={consensus} currency={f.currency} results={results} />
                </Card>
              </div>
              <div className="min-w-0 space-y-6">
                <ConsumerConsensusCard consensus={consensus} currency={f.currency} />
              </div>
            </>
          )}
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
