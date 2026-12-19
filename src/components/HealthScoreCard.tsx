import type { HealthScore, SubScore } from "../lib/valuation/types";
import { fmtInput } from "../lib/format";
import { isBankSector, isHoldingCompanySector } from "../lib/valuation/sectors";

const LABELS: Record<Exclude<keyof HealthScore, "composite">, string> = {
  momentum: "Price momentum",
  growth: "Growth",
  profitability: "Profitability",
  cashFlow: "Cash flow",
  relativeValue: "Relative value",
};

function subScoreTone(value: number): { text: string; bar: string } {
  if (value < 40) return { text: "text-red-400", bar: "bg-red-500" };
  if (value <= 70) return { text: "text-amber-400", bar: "bg-amber-500" };
  return { text: "text-emerald-400", bar: "bg-emerald-500" };
}

export function HealthScoreCard({ health, sector }: { health: HealthScore; sector: string }) {
  const subs = (Object.keys(LABELS) as Array<keyof typeof LABELS>).map(
    (k) => [k, health[k]] as [keyof typeof LABELS, SubScore],
  );

  if (isHoldingCompanySector(sector) || isBankSector(sector)) {
    const message = isHoldingCompanySector(sector)
      ? "Health Score unavailable for holding companies. Valuation uses only asset-based models (NAV = Net Asset Value; SOTP = Sum of Parts)."
      : "Health Score unavailable for banks. Valuation based on book value and earnings.";
    return (
      <section className="rounded-lg border border-gray-800 bg-gray-900/50">
        <div className="border-b border-gray-800 px-4 py-3">
          <h2 className="text-sm font-medium">Health score</h2>
        </div>
        <div className="p-4">
          <p className="inline-block rounded border border-amber-900/50 bg-amber-950/20 px-3 py-2 text-xs text-amber-300">
            {message}
          </p>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">Health score</h2>
      </div>
      <div className="space-y-4 p-4">
        <div className="flex items-baseline gap-2">
          <div className="text-2xl font-medium">{health.composite.toFixed(0)}</div>
          <div className="text-sm text-gray-500">/ 100</div>
        </div>
        <div className="h-1 overflow-hidden rounded bg-gray-800">
          <div className="h-full bg-gray-500" style={{ width: `${health.composite}%` }} />
        </div>
        <ul className="space-y-3 text-sm">
          {subs.map(([key, sub]) => (
            <li key={key}>
              <details>
                <summary className="flex cursor-pointer items-baseline justify-between gap-2 transition-colors duration-150 hover:text-gray-200">
                  <span>
                    {LABELS[key]}
                    {key === "momentum" && typeof sub.inputs.ret12M === "number" && (
                      <span className="ml-1.5 text-xs text-gray-500">
                        (12M relative return: {sub.inputs.ret12M < 0 ? "−" : "+"}
                        {Math.abs(sub.inputs.ret12M * 100).toFixed(0)}%)
                      </span>
                    )}
                  </span>
                  <span className={`font-mono ${subScoreTone(sub.value).text}`}>{sub.value.toFixed(0)}</span>
                </summary>
                <div className="mt-2 h-1 overflow-hidden rounded bg-gray-800">
                  <div className={`h-full ${subScoreTone(sub.value).bar}`} style={{ width: `${sub.value}%` }} />
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-1 text-xs text-gray-500">
                  {Object.entries(sub.inputs).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2">
                      <dt>{k}</dt>
                      <dd className="font-mono" title={String(v)}>{fmtInput(v)}</dd>
                    </div>
                  ))}
                </dl>
              </details>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
