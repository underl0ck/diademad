import type { ConsensusFairValue, ModelCategory, NaReason } from "../lib/valuation/types";
import { MODELS } from "../lib/valuation/registry";
import { isBankSector, isHoldingCompanySector } from "../lib/valuation/sectors";
import { fmtCurrency, fmtPct } from "../lib/format";

type Label = "High" | "Medium" | "Low";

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
  market: "Market",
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
  }
}

function dataQuality(consensus: ConsensusFairValue): Label {
  const missingInputs = consensus.excluded.filter(
    (e) => e.reason === "missing_inputs" || e.reason === "insufficient_history",
  ).length;
  const present = consensus.totalCount - missingInputs;
  const ratio = consensus.totalCount > 0 ? present / consensus.totalCount : 0;
  return ratio > 0.8 ? "High" : ratio > 0.5 ? "Medium" : "Low";
}

function modelAgreement(spread: number): Label {
  return spread < 1.5 ? "High" : spread < 3.0 ? "Medium" : "Low";
}

function inverse(agreement: Label): Label {
  return agreement === "High" ? "Low" : agreement === "Low" ? "High" : "Medium";
}

function tone(label: Label, higherIsBetter: boolean): string {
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
  const undervalued = consensus.varianceVsPrice > 0;
  const toneClass = undervalued ? "text-bull" : "text-bear";
  const label = undervalued ? "Undervalued" : "Overvalued";
  const clamped = Math.abs(consensus.fairValue - consensus.mean) > 0.01;

  const quality = dataQuality(consensus);
  const agreement = modelAgreement(consensus.spread);
  const uncertainty = inverse(agreement);
  const families = FAMILY_ORDER.filter((family) => consensus.familyMedians[family] !== null);

  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">Consensus fair value</h2>
      </div>
      <div className="space-y-4 p-4">
        <div>
          <div className="text-3xl font-semibold">{fmtCurrency(consensus.fairValue, currency)}</div>
          <div className={`text-sm ${toneClass}`}>
            {label} · {fmtPct(consensus.varianceVsPrice, 2)} vs. {fmtCurrency(currentPrice, currency)}
          </div>
          {clamped && (
            <div className="mt-1 text-xs text-gray-500">
              Raw family average {fmtCurrency(consensus.mean, currency)} — clamped to [0.2×, 5×] of price
            </div>
          )}
        </div>

        <dl className="grid grid-cols-3 gap-3 text-xs">
          <Field label="Data Quality" value={quality} valueClassName={tone(quality, true)} />
          <Field label="Model Agreement" value={agreement} valueClassName={tone(agreement, true)} />
          <Field
            label="Valuation Uncertainty"
            value={uncertainty}
            valueClassName={tone(uncertainty, false)}
          />
        </dl>

        <div>
          <div className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">
            Family medians
          </div>
          {families.length > 0 ? (
            <dl className="grid grid-cols-2 gap-2 text-xs">
              {families.map((family) => (
                <Field
                  key={family}
                  label={FAMILY_LABELS[family]}
                  value={fmtCurrency(consensus.familyMedians[family]!, currency)}
                />
              ))}
            </dl>
          ) : (
            <p className="text-xs text-gray-500">No applicable model families.</p>
          )}
          <p className="mt-2 text-xs text-gray-500">
            Equal-weighted across {families.length} families · {consensus.applicableCount} / {consensus.totalCount} models applicable
          </p>
        </div>

        {consensus.excluded.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer text-gray-400 hover:text-gray-200">
              Show excluded models ({consensus.excluded.length})
            </summary>
            <ul className="mt-2 space-y-1 text-gray-500">
              {consensus.excluded.map((e) => (
                <li key={e.id} className="flex justify-between gap-3">
                  <span className="text-gray-300">{MODELS[e.id].name}</span>
                  <span>{reasonLabel(e.reason, sector)}</span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </section>
  );
}

function Field({
  label, value, valueClassName = "text-gray-200",
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div>
      <dt className="text-gray-500">{label}</dt>
      <dd className={`font-mono ${valueClassName}`}>{value}</dd>
    </div>
  );
}
