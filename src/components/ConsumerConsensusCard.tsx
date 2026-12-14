import type { ConsensusFairValue } from "../lib/valuation/types";
import { NA_REASON_CATEGORY_LABELS } from "../lib/valuation/model-status";
import { MODELS } from "../lib/valuation/registry";

function tone(label: "High" | "Medium" | "Low", higherIsBetter: boolean): string {
  if (label === "Medium") return "text-gray-200";
  const isGood = higherIsBetter ? label === "High" : label === "Low";
  return isGood ? "text-bull" : "text-bear";
}

function uncertaintyCopy(consensus: ConsensusFairValue): string[] {
  const copy: string[] = [];

  if (consensus.modelAgreement === "Low") {
    copy.push(
      "Models disagree widely. The fair value is sensitive to assumptions about growth and margins.",
    );
  }
  if (consensus.valuationUncertainty === "High") {
    copy.push(
      "The plausible range of fair values is wide. Treat the headline number as a midpoint, not a target.",
    );
  }
  if (consensus.dataQuality === "Medium" || consensus.dataQuality === "Low") {
    copy.push(
      "Some inputs rely on fallback estimates. Verify fundamentals before acting.",
    );
  }

  if (copy.length === 0) {
    copy.push("Models agree closely and inputs are reliable.");
  }

  return copy;
}

export function ConsumerConsensusCard({
  consensus,
}: {
  consensus: ConsensusFairValue;
}) {
  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">Model confidence</h2>
      </div>
      <div className="space-y-4 p-4">
        <dl className="grid grid-cols-3 gap-3 text-xs">
          <dt className="text-gray-500">Data Quality</dt>
          <dd className={`font-mono ${tone(consensus.dataQuality, true)}`}>
            {consensus.dataQuality}
          </dd>
          <dt className="text-gray-500">Model Agreement</dt>
          <dd className={`font-mono ${tone(consensus.modelAgreement, true)}`}>
            {consensus.modelAgreement}
          </dd>
          <dt className="text-gray-500">Valuation Uncertainty</dt>
          <dd className={`font-mono ${tone(consensus.valuationUncertainty, false)}`}>
            {consensus.valuationUncertainty}
          </dd>
        </dl>

        <p className="text-[11px] leading-relaxed text-gray-400">
          {uncertaintyCopy(consensus).join(" ")}
        </p>

        {consensus.excluded.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer text-gray-400 hover:text-gray-200">
              Show excluded models ({consensus.excluded.length})
            </summary>
            <ul className="mt-2 space-y-1 text-gray-500">
              {consensus.excluded.map((e) => (
                <li key={e.id} className="flex justify-between gap-3">
                  <span className="text-gray-300">{MODELS[e.id].name}</span>
                  <span>
                    {NA_REASON_CATEGORY_LABELS[e.reasonCategory]}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}
