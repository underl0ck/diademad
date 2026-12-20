import type { ConsensusFairValue } from "../lib/valuation/types";
import { NA_REASON_CATEGORY_LABELS } from "../lib/valuation/model-status";
import { MODELS } from "../lib/valuation/registry";
import { fmtCurrency } from "../lib/format";
import { dataQualityTooltip, modelAgreementTooltip } from "./consensusTooltips";
import { DiagnosticBadge } from "./DiagnosticBadge";

function tone(label: "High" | "Medium" | "Low", higherIsBetter: boolean): string {
  if (label === "Medium") return "text-gray-200";
  const isGood = higherIsBetter ? label === "High" : label === "Low";
  return isGood ? "text-bull" : "text-bear";
}

function uncertaintyCopy(consensus: ConsensusFairValue): string[] {
  const copy: string[] = [];

  if (consensus.modelAgreement === "Low" || consensus.valuationUncertainty === "High") {
    copy.push("Low confidence: models disagree. Treat as a midpoint, not a target.");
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
  const withheld = consensus.headlineStatus === "withheld";
  const withheldReasonText = consensus.headlineWithheldReasons
    .map((reason) =>
      reason === "consensus_clamped"
        ? "Models disagree too widely"
        : "Not enough independent models",
    )
    .join(" and ");
  const spreadTitle = consensus.spread > 0
    ? `Fair values span ${consensus.spread.toFixed(1)}× (max/min) across intrinsic models.${consensus.spread >= 3 ? " Models disagree widely." : ""}`
    : undefined;
  const intrinsicFamilyValues = Object.entries(consensus.familyMedians)
    .filter(([k, v]) => k !== "market" && typeof v === "number" && v > 0)
    .map(([, v]) => v as number);
  const familyRange = intrinsicFamilyValues.length >= 2
    ? { min: Math.min(...intrinsicFamilyValues), max: Math.max(...intrinsicFamilyValues) }
    : null;

  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">Model confidence</h2>
      </div>
      <div className="space-y-4 p-4">
        <dl className="flex flex-col gap-2 text-xs sm:flex-row sm:gap-4">
          <div className="sm:flex-1">
            <DiagnosticBadge
              label="Data Quality"
              value={consensus.dataQuality}
              toneClassName={tone(consensus.dataQuality, true)}
              title={dataQualityTooltip(consensus.dataQuality)}
            />
          </div>
          <div className="sm:flex-1">
            <DiagnosticBadge
              label="Model Agreement"
              value={consensus.modelAgreement}
              toneClassName={tone(consensus.modelAgreement, true)}
              title={modelAgreementTooltip(consensus.modelAgreement)}
            />
          </div>
          <div className="sm:flex-1">
            <DiagnosticBadge
              label="Valuation Uncertainty"
              value={consensus.valuationUncertainty}
              toneClassName={tone(consensus.valuationUncertainty, false)}
              title={spreadTitle}
            />
          </div>
        </dl>
        {familyRange && consensus.modelAgreement !== "High" ? (
          <p className="text-xs text-gray-500">
            (range {fmtCurrency(familyRange.min, currency)} – {fmtCurrency(familyRange.max, currency)})
          </p>
        ) : null}

        <p className="text-[11px] leading-relaxed text-gray-400">
          {uncertaintyCopy(consensus).join(" ")}
        </p>

        {withheld && (
          <p className="text-[11px] leading-relaxed text-gray-500">
            Fair value withheld ({withheldReasonText}).
          </p>
        )}

        {clamped && !withheld && (
          <p className="text-[11px] leading-relaxed text-amber-400/90">
            Capped at 20% of price — models disagree strongly with market. Raw output: {fmtCurrency(consensus.mean, currency)}.
          </p>
        )}

        {consensus.excluded.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer text-gray-400 transition-colors duration-150 hover:text-gray-200">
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
