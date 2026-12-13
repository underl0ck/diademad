import type { ConsensusFairValue, NaReason } from "../lib/valuation/types";
import { MODELS } from "../lib/valuation/registry";
import { isBankSector, isHoldingCompanySector } from "../lib/valuation/sectors";
import { fmtCurrency, fmtPct } from "../lib/format";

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

export function ConsensusCard({
  consensus, currentPrice, currency, sector,
}: {
  consensus: ConsensusFairValue;
  currentPrice: number;
  currency: string;
  sector: string;
}) {
  const undervalued = consensus.varianceVsPrice > 0;
  const tone = undervalued ? "text-bull" : "text-bear";
  const label = undervalued ? "Undervalued" : "Overvalued";
  const clamped = Math.abs(consensus.fairValue - consensus.median) > 0.01;

  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">Consensus fair value</h2>
      </div>
      <div className="space-y-4 p-4">
        <div>
          <div className="text-3xl font-semibold">{fmtCurrency(consensus.fairValue, currency)}</div>
          <div className={`text-sm ${tone}`}>
            {label} · {fmtPct(consensus.varianceVsPrice, 2)} vs. {fmtCurrency(currentPrice, currency)}
          </div>
          {clamped && (
            <div className="mt-1 text-xs text-gray-500">
              Raw median {fmtCurrency(consensus.median, currency)} — clamped to [0.2×, 5×] of price
            </div>
          )}
        </div>

        <dl className="grid grid-cols-3 gap-3 text-xs">
          <Field label="Applicable Models" value={`${consensus.applicableCount} / ${consensus.totalCount}`} />
          <Field label="Model Dispersion" value={`${consensus.spread.toFixed(2)}×`} />
          <Field
            label="Confidence"
            value={consensus.certainty.toUpperCase()}
            valueClassName={
              consensus.certainty === "high" ? "text-bull"
              : consensus.certainty === "low" ? "text-bear"
              : "text-gray-200"
            }
          />
        </dl>

        <dl className="grid grid-cols-3 gap-3 text-xs">
          <Field label="Median" value={fmtCurrency(consensus.median, currency)} />
          <Field label="Mean" value={fmtCurrency(consensus.mean, currency)} />
          <Field label="Std dev" value={fmtCurrency(consensus.stdDev, currency)} />
        </dl>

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
