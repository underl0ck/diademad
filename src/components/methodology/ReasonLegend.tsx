import type { NaReason, NaReasonCategory } from "../../lib/valuation/types";

const REASONS: { code: NaReason | NaReasonCategory; label: string; meaning: string }[] = [
  { code: "excluded_by_sector", label: "Excluded by sector", meaning: "The model is not designed for this sector or business type." },
  { code: "missing_data", label: "Missing data", meaning: "Required company metrics are missing, negative, or have insufficient history." },
  { code: "missing_peers", label: "Missing peers", meaning: "The model cannot find valid comparable-company multiples." },
  { code: "model_constraint", label: "Model constraint", meaning: "The model's financial assumptions or mathematical constraints are not satisfied." },
  { code: "invalid_for_financials", label: "Not valid for financials", meaning: "DCF/FCFF/FCFE/P-S/EV-style enterprise cash-flow models are not meaningful for banks/holding companies." },
  { code: "not_applicable_sector", label: "Not applicable to sector", meaning: "Model metric is not meaningful for this sector (e.g., EV/EBITDA for financials)." },
  { code: "not_asset_heavy", label: "Not an asset-heavy business", meaning: "Asset/sum-of-parts models apply to financial/asset-heavy sectors, not this business type." },
  { code: "low_dividend_yield", label: "Dividend yield too low (<2%)", meaning: "Dividend discount models require a meaningful yield (>= 2%)." },
  { code: "no_dividends", label: "No meaningful dividend", meaning: "Dividend too small or no payout to support a dividend model." },
  { code: "negative_fcf", label: "Negative free cash flow", meaning: "Cash-flow valuation needs positive FCF/FCFE." },
  { code: "negative_earnings", label: "Negative earnings / EVA", meaning: "Earnings-based model needs positive earnings/economic profit." },
  { code: "growth_exceeds_discount_rate", label: "Growth >= discount rate", meaning: "Model math undefined when growth >= required return." },
  { code: "missing_inputs", label: "Missing required inputs", meaning: "A required input/peer multiple is unavailable." },
  { code: "insufficient_history", label: "Insufficient history", meaning: "Not enough historical data to compute reliably." },
];

export function ReasonLegend() {
  return (
    <div className="mt-4 overflow-x-auto">
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Reason legend</p>
      <table className="w-full min-w-[520px] text-left text-xs">
        <thead>
          <tr className="border-b border-gray-700 text-gray-500">
            <th className="py-1.5 pr-3 font-medium">Code</th>
            <th className="py-1.5 pr-3 font-medium">Label</th>
            <th className="py-1.5 font-medium">Meaning</th>
          </tr>
        </thead>
        <tbody className="text-gray-400">
          {REASONS.map((r) => (
            <tr key={r.code} className="border-b border-gray-800/80 align-top">
              <td className="py-1.5 pr-3 font-mono text-[11px] text-amber-400/90">{r.code}</td>
              <td className="py-1.5 pr-3 text-gray-300">{r.label}</td>
              <td className="py-1.5">{r.meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
