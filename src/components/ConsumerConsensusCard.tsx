import type { ConsensusFairValue } from "../lib/valuation/types";
import { NA_REASON_CATEGORY_LABELS } from "../lib/valuation/model-status";
import { MODELS } from "../lib/valuation/registry";
import { fmtCurrency } from "../lib/format";
import { dataQualityTooltip, modelAgreementTooltip } from "./consensusTooltips";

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
  currency,
}: {
  consensus: ConsensusFairValue;
  currency: string;
}) {
  const clamped = consensus.intrinsicFairValue !== null
    && consensus.intrinsicFairValue > 0
    && Math.abs(consensus.intrinsicFairValue - consensus.mean) > 0.01;
  const spreadTitle = consensus.spread > 0
    ? `Fair values span ${consensus.spread.toFixed(1)}× (max/min) across intrinsic models.${consensus.spread >= 3 ? " Models disagree widely." : ""}`
    : undefined;

  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">Model confidence</h2>
      </div>
      <div className="space-y-4 p-4">
        <dl className="flex flex-col gap-2 sm:flex-row sm:gap-4 text-xs">
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-gray-500">Data Quality</dt>
            <dd
              className={`font-mono ${tone(consensus.dataQuality, true)}`}
              title={dataQualityTooltip(consensus.dataQuality)}
            >
              {consensus.dataQuality}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-gray-500">Model Agreement</dt>
            <dd
              className={`font-mono ${tone(consensus.modelAgreement, true)}`}
              title={modelAgreementTooltip(consensus.modelAgreement)}
            >
              {consensus.modelAgreement}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <dt className="text-gray-500">Valuation Uncertainty</dt>
            <dd className={`font-mono ${tone(consensus.valuationUncertainty, false)}`} title={spreadTitle}>
              {consensus.valuationUncertainty}
            </dd>
          </div>
        </dl>

        <p className="text-[11px] leading-relaxed text-gray-400">
          {uncertaintyCopy(consensus).join(" ")}
        </p>

        {clamped && (
          <p className="text-[11px] leading-relaxed text-amber-400/90">
            Capped at 20% of price — models disagree strongly with market. Raw output: {fmtCurrency(consensus.mean, currency)}.
          </p>
        )}

        {consensus.excluded.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer text-gray-400 hover:text-gray-200">
              Why are {consensus.excluded.length} models excluded?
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
