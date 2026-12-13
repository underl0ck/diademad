import type { Fundamentals, ModelResult } from "../lib/valuation/types";
import { classifyNaReason, NA_REASON_CATEGORY_LABELS } from "../lib/valuation/model-status";
import { fmtCurrency, fmtPct, fmtInput } from "../lib/format";
import { SensitivityTable } from "./SensitivityTable";

export function ModelTable({
  results, currentPrice, currency, peerSource,
}: {
  results: ModelResult[];
  currentPrice: number;
  currency: string;
  peerSource?: Fundamentals["peerSource"];
}) {
  const sorted = [...results].sort((a, b) => {
    const cat = a.category.localeCompare(b.category);
    return cat !== 0 ? cat : a.modelName.localeCompare(b.modelName);
  });
  const peerSourceLabel = peerSource === "yahoo_fallback"
    ? "Industry standard fallbacks"
    : peerSource === "live"
      ? "Live market peers"
      : null;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-xs uppercase tracking-wide text-gray-500">
          <tr className="border-b border-gray-800">
            <th className="px-2 py-2 text-left">
              <div>Model</div>
              {peerSourceLabel && sorted.some((result) => result.category === "multiple") && (
                <div className="mt-1 normal-case tracking-normal text-gray-600">
                  Peer data: {peerSourceLabel}
                </div>
              )}
            </th>
            <th className="px-2 py-2 text-right">Fair value</th>
            <th className="px-2 py-2 text-right">vs. price</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <Row key={r.modelId} result={r} currentPrice={currentPrice} currency={currency} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Row({ result, currentPrice, currency }: { result: ModelResult; currentPrice: number; currency: string }) {
  const catLabel = result.category.replace(/_/g, " ");

  if (result.status === "n/a") {
    const category = result.reasonCategory ?? classifyNaReason(result.reason, result.detail);
    return (
      <tr className="border-b border-gray-800/50 text-gray-500">
        <td className="px-2 py-2">
          <div>{result.modelName}</div>
          <div className="text-xs text-gray-600">{catLabel}</div>
        </td>
        <td colSpan={2} className="px-2 py-2 text-right text-xs italic">
          n/a — {NA_REASON_CATEGORY_LABELS[category]}
          <span className="ml-2 text-gray-600">({result.detail})</span>
        </td>
      </tr>
    );
  }

  const variance = (result.fairValue - currentPrice) / currentPrice;
  const tone = variance > 0 ? "text-bull" : "text-bear";

  return (
    <tr className="border-b border-gray-800/50 hover:bg-gray-800/30">
      <td className="px-2 py-2">
        <details>
          <summary className="cursor-pointer">
            <div>{result.modelName}</div>
            <div className="text-xs text-gray-500">{catLabel}</div>
          </summary>
          <dl className="mt-2 grid grid-cols-2 gap-1 text-xs text-gray-500">
            {Object.entries(result.inputs).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2">
                <dt>{k}</dt>
                <dd className="font-mono" title={String(v)}>{fmtInput(v)}</dd>
              </div>
            ))}
          </dl>
          {result.assumptions?.includes("dividend_normalized_for_sustainability") && (
            <p className="mt-2 text-xs text-amber-400/90">
              Payout exceeded 100%; the dividend input uses the lower of DPS and trailing EPS.
            </p>
          )}
          {result.sensitivity && (
            <SensitivityTable sensitivity={result.sensitivity} currency={currency} />
          )}
        </details>
      </td>
      <td className="px-2 py-2 text-right font-mono">{fmtCurrency(result.fairValue, currency)}</td>
      <td className={`px-2 py-2 text-right font-mono ${tone}`}>{fmtPct(variance, 1)}</td>
    </tr>
  );
}
