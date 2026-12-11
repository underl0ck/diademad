import { lazy, Suspense, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { fetchValuation } from "../lib/api";
import { ConsensusFormulaCard } from "../components/methodology/ConsensusFormulaCard";
import { ConsensusEvidenceTable } from "../components/methodology/ConsensusEvidenceTable";
import { ApplicabilityMatrix } from "../components/methodology/ApplicabilityMatrix";
import { ReasonLegend } from "../components/methodology/ReasonLegend";
import { SectorWeightMatrix, SectorRoutingRules, SectorExampleCards, KnownLimitationsCard } from "../components/methodology/SectorLogicSection";
import { DataProvenancePanel, WhatWeDoNotDo, KnownLimits } from "../components/methodology/DataSourcesSection";

const ModelDispersionChart = lazy(() => import("../components/methodology/ModelDispersionChart"));

const TICKERS = ["ITSA4", "EMBJ3", "GRND3"] as const;

export default function MethodologyPage() {
  const [selected, setSelected] = useState<(typeof TICKERS)[number]>("ITSA4");
  const { data, isLoading, error } = useQuery({
    queryKey: ["methodology-live"],
    queryFn: () => Promise.all(TICKERS.map(fetchValuation)),
    staleTime: 5 * 60 * 1000,
  });
  const selectedFundamentals = data?.find((row) => row.ticker === selected)?.fundamentals;

  return (
    <div className="min-h-screen">
      <header className="border-b border-gray-800">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-4">
            <Link to="/" className="text-lg font-semibold tracking-tight hover:text-gray-300">
              diademad
            </Link>
            <span className="hidden text-gray-700 sm:inline">/</span>
            <span className="hidden text-sm text-gray-400 sm:inline">methodology</span>
          </div>
          <div className="flex items-center gap-3 text-xs">
            <span className="rounded bg-gray-800 px-2 py-1 uppercase tracking-wide text-gray-400">
              brapi · live · {selectedFundamentals?.asOf ?? "…"}
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        <div className="space-y-3">
          <p className="text-xs font-medium uppercase tracking-wider text-gray-500">Scientific Methodology</p>
          <h1 className="text-3xl font-semibold tracking-tight text-gray-100">
            One consensus, 24 auditable models.
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-gray-400">
            No magic, no black box, no AI-estimated values. Every number is traceable to a named model,
            explicit inputs, and a deterministic formula.
          </p>
          <div className="flex items-center gap-2 pt-1">
            <span className="text-xs text-gray-500">Chart ticker:</span>
            {TICKERS.map((t) => (
              <button
                key={t}
                onClick={() => setSelected(t)}
                className={`rounded border px-2 py-1 text-xs font-mono ${
                  selected === t
                    ? "border-gray-500 bg-gray-800 text-gray-100"
                    : "border-gray-800 text-gray-400 hover:border-gray-600 hover:text-gray-200"
                }`}
                aria-pressed={selected === t}
              >
                {t}
              </button>
            ))}
            <span className="ml-2 text-[11px] text-gray-600">(controls Section C dispersion chart)</span>
          </div>
          <p className="max-w-3xl text-[11px] leading-relaxed text-gray-500">
            Peers and analyst targets are currently static placeholders for the 3 benchmark tickers. Live peer discovery is on the roadmap.
          </p>
        </div>

        {isLoading && <div className="text-sm text-gray-400">Loading live valuations…</div>}
        {error && <div className="text-sm text-bear">Failed to load live valuations: {String(error)}</div>}

        {data && (
          <>
            <ConsensusFormulaCard />
            <ConsensusEvidenceTable data={data} />

            <section className="rounded-xl border border-gray-800 bg-gray-900/40 p-6">
              <div className="mb-4">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">Section B — Applicability</p>
                <h2 className="mt-1 text-lg font-semibold text-gray-100">We'd rather say N/A than guess.</h2>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-400">
                  Each model runs on the same fundamentals. When a model is not defensible for the data or
                  sector, it returns <span className="font-mono text-amber-300/90">N/A</span> with an explicit
                  reason — it is excluded from consensus, never silently guessed.
                </p>
              </div>
              <ApplicabilityMatrix tickers={data} />
              <ReasonLegend />
            </section>

            <section className="rounded-xl border border-gray-800 bg-gray-900/40 p-6">
              <div className="mb-4">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">Section C — Dispersion</p>
                <h2 className="mt-1 text-lg font-semibold text-gray-100">See the range, not just the average.</h2>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-400">
                  Every applicable model is plotted by fair value and category. Vertical lines mark price, consensus,
                  min/max, and the external reference target. Wide spread = high uncertainty (visible, not hidden).
                </p>
              </div>
              <Suspense fallback={<div className="h-[340px] animate-pulse rounded bg-gray-800/40" />}>
                <ModelDispersionChart ticker={selected} data={data} />
              </Suspense>
            </section>

            <section className="rounded-xl border border-gray-800 bg-gray-900/40 p-6">
              <div className="mb-4">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">Section D — Sector-specific logic</p>
                <h2 className="mt-1 text-lg font-semibold text-gray-100">Method adapts to business type.</h2>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-400">
                  Not one-size-fits-all. Category weights and applicability rules change by sector so the consensus
                  reflects how each business is actually valued.
                </p>
              </div>
              <SectorWeightMatrix data={data} selected={selected} />
              <SectorRoutingRules />
              <SectorExampleCards data={data} />
              <KnownLimitationsCard />
            </section>

            <section className="rounded-xl border border-gray-800 bg-gray-900/40 p-6">
              <div className="mb-4">
                <p className="text-xs font-medium uppercase tracking-wider text-gray-500">Section E — Data sources & trust</p>
                <h2 className="mt-1 text-lg font-semibold text-gray-100">Here's our math, here's our data, here's what we don't do.</h2>
                <p className="mt-2 max-w-3xl text-sm leading-relaxed text-gray-400">
                  Every output is traceable to a named source, timestamp, and model. Where we can't be defensible, we show N/A.
                </p>
              </div>
              <DataProvenancePanel data={data} />
              <WhatWeDoNotDo />
              <KnownLimits />
            </section>
          </>
        )}
      </main>
    </div>
  );
}
