import { lazy, Suspense } from "react";

const KatexBlock = lazy(() => import("./KatexBlock"));

const STEPS = [
  {
    n: 1,
    title: "Run all models",
    body: "24 independent models run per ticker. Each returns ok (fair value + confidence + inputs) or n/a (explicit reason). No silent drops.",
  },
  {
    n: 2,
    title: "Trim outliers",
    body: "Sort applicable fair values and drop the bottom 15% and top 15% (middle 70% kept) so a single extreme model cannot dominate.",
  },
  {
    n: 3,
    title: "Confidence-weighted mean",
    body: "Aggregate the trimmed set using each model's confidence and a sector category multiplier (see Sector Logic).",
  },
  {
    n: 4,
    title: "Price clamp",
    body: "Clamp the result to [0.2x current price, 5.0x current price] to reject pathological outputs.",
  },
];

const FORMULA = String.raw`\mathrm{Consensus} = \operatorname{clamp}_{[0.2P,\;5P]}\!\left(\frac{\sum_{i \in T} FV_i \cdot c_i \cdot w_{cat(i),\,sector}}{\sum_{i \in T} c_i \cdot w_{cat(i),\,sector}}\right)`;

export function ConsensusFormulaCard() {
  return (
    <section className="w-full max-w-full overflow-hidden rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="flex items-baseline justify-between border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">How it’s computed</h2>
        <span className="text-xs text-gray-500">deterministic · auditable</span>
      </div>
      <div className="grid min-w-0 gap-6 p-4 lg:grid-cols-2">
        <ol className="min-w-0 space-y-4">
          {STEPS.map((s) => (
            <li key={s.n} className="flex gap-3">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-gray-700 font-mono text-[10px] text-gray-300">
                {s.n}
              </span>
              <div>
                <div className="text-sm text-gray-100">{s.title}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-gray-400">{s.body}</div>
              </div>
            </li>
          ))}
        </ol>

        <div className="min-w-0 space-y-4">
          <div className="rounded border border-gray-800 bg-gray-950/60 p-4">
            <div className="mb-2 text-[10px] font-medium uppercase tracking-wider text-gray-500">
              Consensus formula
            </div>
            <div className="w-full overflow-x-auto text-gray-100">
              <Suspense fallback={<div className="h-10 animate-pulse rounded bg-gray-800/60" />}>
                <KatexBlock expression={FORMULA} />
              </Suspense>
            </div>
          </div>
          <dl className="grid grid-cols-1 gap-2 text-xs text-gray-400 sm:grid-cols-2">
            <Def sym="FVᵢ" text="fair value from model i (per share)" />
            <Def sym="cᵢ" text="model confidence (0–1, base)" />
            <Def sym="w" text="category weight by sector (Sec. D)" />
            <Def sym="T" text="applicable models after 15%/15% trim" />
            <Def sym="P" text="current market price" />
            <Def sym="clamp" text="bounded to [0.2P, 5P]" />
          </dl>
          <p className="text-xs text-gray-500">
            Also reported (untrimmed, for comparison): <span className="text-gray-300">Median</span> and{" "}
            <span className="text-gray-300">Mean</span> of all applicable models.
          </p>
        </div>
      </div>
    </section>
  );
}

function Def({ sym, text }: { sym: string; text: string }) {
  return (
    <div className="flex gap-2">
      <dt className="w-14 shrink-0 font-mono text-gray-300">{sym}</dt>
      <dd>{text}</dd>
    </div>
  );
}
