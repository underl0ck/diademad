import type { ConsensusFairValue, ConsensusLabel, ModelCategory, NaReason } from "../lib/valuation/types";
import { NA_REASON_CATEGORY_LABELS } from "../lib/valuation/model-status";
import { MODELS } from "../lib/valuation/registry";
import { isBankSector, isHoldingCompanySector } from "../lib/valuation/sectors";
import { fmtCurrency, fmtPct } from "../lib/format";
import { dataQualityTooltip, modelAgreementTooltip } from "./consensusTooltips";
import { DiagnosticBadge } from "./DiagnosticBadge";

const FAMILY_ORDER: ModelCategory[] = [
  "cash_flow",
  "earnings",
  "multiple",
  "dividend",
  "asset",
  "market",
];

const FAMILY_LABELS: Record<ModelCategory, string> = {
  cash_flow: "Cash flow",
  earnings: "Earnings",
  multiple: "Multiple",
  dividend: "Dividend",
  asset: "Asset",
  market: "Analyst target",
};

function reasonLabel(reason: NaReason, sector: string): string {
  switch (reason) {
    case "invalid_for_financials":
      return isHoldingCompanySector(sector) ? "Not valid for holdings"
        : isBankSector(sector) ? "Not valid for banks"
        : "Not valid for financials";
    case "not_applicable_sector":
      return "Not applicable to sector";
    case "not_asset_heavy":
      return "Not asset-heavy";
    case "negative_earnings":
      return "Negative earnings";
    case "negative_fcf":
      return "Negative cash flow";
    case "low_dividend_yield":
      return "Dividend yield too low";
    case "no_dividend":
    case "no_dividends":
      return "No meaningful dividend";
    case "growth_exceeds_discount_rate":
      return "Growth exceeds discount rate";
    case "insufficient_history":
      return "Insufficient history";
    case "missing_inputs":
      return "Missing inputs";
    case "currency_mismatch":
      return "Currency mismatch";
  }
}

function tone(label: ConsensusLabel, higherIsBetter: boolean): string {
  if (label === "Medium") return "text-gray-200";
  const isGood = higherIsBetter ? label === "High" : label === "Low";
  return isGood ? "text-bull" : "text-bear";
}

export function ConsensusCard({
  consensus, currentPrice, currency, sector,
}: {
  consensus: ConsensusFairValue;
  currentPrice: number;
  currency: string;
  sector: string;
}) {
  const hasIntrinsic = consensus.intrinsicFairValue !== null && consensus.intrinsicFairValue > 0;
  const severeMismatch = consensus.currencyMismatchSevere;
  const undervalued = consensus.varianceVsPrice > 0;
  const toneClass = undervalued ? "text-bull" : "text-bear";
  const label = undervalued ? "Undervalued" : "Overvalued";
  const clamped = consensus.intrinsicFairValue !== null
    && consensus.intrinsicFairValue > 0
    && Math.abs(consensus.intrinsicFairValue - consensus.mean) > 0.01;
  const spreadTitle = consensus.spread > 0
    ? `Fair values span ${consensus.spread.toFixed(1)}× (max/min) across intrinsic models.${consensus.spread >= 3 ? " Models disagree widely." : ""}`
    : undefined;

  const families = FAMILY_ORDER.filter(
    (family) => family !== "market" && consensus.familyMedians[family] !== null,
  );
  const intrinsicFamilyCount = families.length;
  const intrinsicFamilyValues = Object.entries(consensus.familyMedians)
    .filter(([k, v]) => k !== "market" && typeof v === "number" && v > 0)
    .map(([, v]) => v as number);
  const familyRange = intrinsicFamilyValues.length >= 2
    ? { min: Math.min(...intrinsicFamilyValues), max: Math.max(...intrinsicFamilyValues) }
    : null;

  return (
    <section className="min-w-0 max-w-full rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">Intrinsic Fair Value</h2>
      </div>
      <div className="space-y-4 p-4">
        <div>
          <div className={`text-4xl font-semibold ${severeMismatch ? "text-amber-300" : ""}`}>
            {severeMismatch && !hasIntrinsic
              ? "Valuation unavailable"
              : hasIntrinsic
                ? fmtCurrency(consensus.intrinsicFairValue!, currency)
                : "N/A"}
          </div>
          {familyRange && consensus.modelAgreement !== "High" ? (
            <div className="text-xs text-gray-500">
              (range {fmtCurrency(familyRange.min, currency)} – {fmtCurrency(familyRange.max, currency)})
            </div>
          ) : null}
          {severeMismatch && !hasIntrinsic ? (
            <div className="text-sm text-amber-300/90">
              Currency data mismatch detected — cannot compute reliably
            </div>
          ) : severeMismatch && hasIntrinsic ? (
            <div className="text-sm text-amber-300/90">
              Based on {intrinsicFamilyCount} families (currency mismatch excluded)
            </div>
          ) : hasIntrinsic ? (
            <div className={`text-sm ${toneClass}`}>
              {label} · {fmtPct(consensus.varianceVsPrice, 2, currency)} vs. {fmtCurrency(currentPrice, currency)}
            </div>
          ) : (
            <div className="text-sm text-gray-500">No applicable intrinsic models</div>
          )}
          {clamped && (
            <div className="mt-1 text-xs text-gray-500">
              Raw family average {fmtCurrency(consensus.mean, currency)} — clamped to [0.2×, 5×] of price
            </div>
          )}
        </div>

        <div
          className={
            consensus.marketExpectations != null
              ? "rounded bg-gray-950/40 p-3"
              : "flex items-baseline justify-between gap-3 rounded bg-gray-950/40 px-3 py-2"
          }
        >
          <div className="text-xs uppercase tracking-wider text-gray-500">
            Market expectations (analysts)
          </div>
          {consensus.marketExpectations != null ? (
            <>
              <div className="font-mono text-lg text-gray-100">
                {fmtCurrency(consensus.marketExpectations, currency)}
              </div>
              <div className="break-words text-xs text-gray-500">
                Market expectations reflect analyst consensus and may include future growth not yet in historical cash flows. This is excluded from intrinsic valuation.
              </div>
            </>
          ) : (
            <div
              className="font-mono text-xs text-gray-500"
              title="Market expectations reflect analyst consensus and may include future growth not yet in historical cash flows. This is excluded from intrinsic valuation."
            >
              N/A
            </div>
          )}
        </div>

        <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <DiagnosticBadge
            label="Data Quality"
            value={consensus.dataQuality}
            toneClassName={tone(consensus.dataQuality, true)}
            title={dataQualityTooltip(consensus.dataQuality)}
          />
          <DiagnosticBadge
            label="Model Agreement"
            value={consensus.modelAgreement}
            toneClassName={tone(consensus.modelAgreement, true)}
            title={modelAgreementTooltip(consensus.modelAgreement)}
          />
          <DiagnosticBadge
            label="Valuation Uncertainty"
            value={consensus.valuationUncertainty}
            toneClassName={tone(consensus.valuationUncertainty, false)}
            title={spreadTitle}
          />
        </dl>

        <div>
          <div className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">
            Family medians · Stage 1
          </div>
          {families.length > 0 ? (
            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              {families.map((family) => (
                <div key={family}>
                  <dt className="text-[10px] uppercase tracking-wide text-gray-500">
                    {FAMILY_LABELS[family]}
                  </dt>
                  <dd className="mt-1 font-mono text-lg text-gray-100">
                    {fmtCurrency(consensus.familyMedians[family]!, currency)}
                  </dd>
                </div>
              ))}
            </dl>
          ) : (
            <p className="text-xs text-gray-500">No applicable model families.</p>
          )}
          <p className="mt-2 break-words text-xs text-gray-500">
            Equal-weighted across {intrinsicFamilyCount} families ({consensus.applicableCount} models applicable).
          </p>
          <p className="mt-1 break-words text-xs text-gray-500">
            Models are grouped into families. The median of each family is calculated first, then families are equal-weighted to prevent correlated models (like 6 DCF variants) from skewing the result.
          </p>
        </div>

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
                    {NA_REASON_CATEGORY_LABELS[e.reasonCategory]} · {reasonLabel(e.reason, sector)}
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

