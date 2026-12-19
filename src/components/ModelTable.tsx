import { Fragment, useState } from "react";
import type { ConsensusFairValue, Fundamentals, ModelCategory, ModelResult } from "../lib/valuation/types";
import { classifyNaReason, NA_REASON_CATEGORY_LABELS } from "../lib/valuation/model-status";
import { fmtCurrency, fmtPct, fmtInput } from "../lib/format";
import { SensitivityTable } from "./SensitivityTable";

const FAMILY_ORDER: ModelCategory[] = [
  "cash_flow",
  "earnings",
  "multiple",
  "dividend",
  "asset",
  "market",
];

const FAMILY_LABELS: Record<ModelCategory, string> = {
  cash_flow: "Cash Flow",
  earnings: "Earnings",
  multiple: "Multiple",
  dividend: "Dividend",
  asset: "Asset",
  market: "Analyst target",
};

const WARNING_ASSUMPTIONS: ReadonlySet<string> = new Set([
  "fcf_above_5y_average",
  "fcf_growth_trend",
  "eps_forward_rejected",
  "dividend_normalized_for_sustainability",
]);

export function ModelTable({
  results, currentPrice, currency, peerSource, assumptions, familyMedians,
}: {
  results: ModelResult[];
  currentPrice: number;
  currency: string;
  peerSource?: Fundamentals["peerSource"];
  assumptions?: Fundamentals["assumptions"];
  familyMedians: ConsensusFairValue["familyMedians"];
}) {
  const sorted = [...results].sort((a, b) => {
    const cat = a.category.localeCompare(b.category);
    return cat !== 0 ? cat : a.modelName.localeCompare(b.modelName);
  });
  const [expandedFamilies, setExpandedFamilies] = useState<Set<ModelCategory>>(() => new Set());
  const groups = FAMILY_ORDER.map((category) => ({
    category,
    results: sorted.filter((result) => result.category === category),
  })).filter((group) => group.results.length > 0);
  const allExpanded = groups.length > 0 && groups.every(({ category }) => expandedFamilies.has(category));

  function toggleFamily(category: ModelCategory) {
    setExpandedFamilies((current) => {
      const next = new Set(current);
      if (next.has(category)) next.delete(category);
      else next.add(category);
      return next;
    });
  }

  function toggleAllFamilies() {
    setExpandedFamilies(allExpanded ? new Set() : new Set(groups.map(({ category }) => category)));
  }

  const peerSourceLabel = peerSource === "yahoo_fallback"
    ? "Industry standard fallbacks"
    : peerSource === "live"
      ? "Live market peers"
      : null;

  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button
          type="button"
          onClick={toggleAllFamilies}
          className="rounded border border-gray-700 px-2 py-1 text-xs text-gray-400 transition-colors duration-150 hover:border-gray-500 hover:text-gray-200"
        >
          {allExpanded ? "Collapse all" : "Expand all"}
        </button>
      </div>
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
        {groups.map(({ category, results: familyResults }) => {
          const applicableCount = familyResults.filter((result) => result.status === "ok").length;
          const excludedCount = familyResults.length - applicableCount;
          const warningCount = familyResults.filter((result) =>
            result.assumptions?.some((assumption) => WARNING_ASSUMPTIONS.has(assumption)),
          ).length;
          const expanded = expandedFamilies.has(category);
          const familyId = `model-family-rows-${category}`;
          const median = familyMedians[category];

          return (
            <Fragment key={category}>
              <tbody>
                <tr className="border-b border-gray-800">
                  <td colSpan={3} className="px-2 py-2">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={familyId}
                      onClick={() => toggleFamily(category)}
                      className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded bg-gray-950/40 px-3 py-2 text-left transition-colors duration-150 hover:bg-gray-800/50"
                    >
                      <span className="font-medium text-gray-200">
                        {FAMILY_LABELS[category]} — {median != null ? fmtCurrency(median, currency) : "N/A"} — {applicableCount} of {familyResults.length} models
                        {excludedCount > 0 && ` (${excludedCount} excluded)`}
                        {warningCount > 0 && (
                          <span
                            className="ml-1.5 inline-block text-amber-300"
                            title={`${warningCount} ${warningCount === 1 ? "model" : "models"} with assumptions`}
                          >
                            ⚠
                          </span>
                        )}
                      </span>
                      <span aria-hidden="true" className="text-gray-500">
                        {expanded ? "−" : "+"}
                      </span>
                    </button>
                  </td>
                </tr>
              </tbody>
              <tbody
                id={familyId}
                className={`family-rows${expanded ? " is-open" : ""}`}
              >
                {familyResults.map((result) => (
                  <Row
                    key={result.modelId}
                    result={result}
                    currentPrice={currentPrice}
                    currency={currency}
                    assumptions={assumptions}
                  />
                ))}
              </tbody>
            </Fragment>
          );
        })}
        </table>
      </div>
    </div>
  );
}

function Row({
  result,
  currentPrice,
  currency,
  assumptions,
}: {
  result: ModelResult;
  currentPrice: number;
  currency: string;
  assumptions?: Fundamentals["assumptions"];
}) {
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
    <tr className="border-b border-gray-800/50 transition-colors duration-150 hover:bg-gray-800/30">
      <td className="px-2 py-2">
        <details>
          <summary className="cursor-pointer">
            <div className="flex flex-wrap items-center gap-1.5">
              <span>{result.modelName}</span>
              {result.assumptions?.includes("fcf_above_5y_average") && (
                <span
                  className="rounded bg-amber-950/40 px-1.5 py-0.5 font-sans text-[10px] text-amber-300"
                  title="FCF TTM is well above its 5Y average — terminal growth may overstate intrinsic value."
                >
                  FCF
                </span>
              )}
              {result.assumptions?.includes("fcf_growth_trend") && (
                <span
                  className="rounded bg-sky-950/40 px-1.5 py-0.5 font-sans text-[10px] text-sky-200"
                  title="FCF has grown consistently for 3+ consecutive years — terminal growth may understate intrinsic value."
                >
                  FCF▲
                </span>
              )}
              {result.assumptions?.includes("dividend_normalized_for_sustainability") && (
                <span
                  className="rounded bg-amber-950/40 px-1.5 py-0.5 font-sans text-[10px] text-amber-300"
                  title="Payout exceeded 100%; the dividend input uses the lower of DPS and trailing EPS."
                >
                  Div
                </span>
              )}
              {result.assumptions?.includes("eps_forward_rejected") && (
                <span
                  className="rounded bg-amber-950/40 px-1.5 py-0.5 font-sans text-[10px] text-amber-300"
                  title="Forward EPS diverged too far from trailing EPS and was rejected; trailing EPS used instead."
                >
                  EPS
                </span>
              )}
              {result.category === "market" && (
                <span
                  className="rounded bg-gray-800 px-1.5 py-0.5 font-sans text-[10px] text-gray-400"
                  title="Analyst consensus is an external benchmark and is excluded from the intrinsic fair value."
                >
                  excluded from intrinsic
                </span>
              )}
            </div>
            <div className="text-xs text-gray-500">{catLabel}</div>
          </summary>
          <dl className="mt-2 grid grid-cols-1 gap-1 text-xs text-gray-500">
            {Object.entries(result.inputs).map(([k, v]) => (
              <div key={k} className="flex justify-between gap-2">
                <dt>{k}</dt>
                <dd className="font-mono" title={String(v)}>{fmtInput(v)}</dd>
              </div>
            ))}
          </dl>
          {result.category === "cash_flow" && assumptions && (
            <dl className="mt-3 grid max-w-sm grid-cols-2 gap-x-4 gap-y-1 border-t border-gray-800 pt-2 text-[11px] text-gray-500 tabular-nums">
              {typeof result.inputs.wacc === "number" && (
                <>
                  <dt>WACC</dt>
                  <dd className="text-right font-mono text-gray-300">{fmtPct(result.inputs.wacc, 2, currency)}</dd>
                </>
              )}
              {typeof assumptions.costOfDebt === "number" && (
                <>
                  <dt>Cost of debt (after-tax)</dt>
                  <dd className="flex items-center justify-end gap-1.5 font-mono text-gray-300">
                    {fmtPct(assumptions.costOfDebt, 2, currency)}
                    {assumptions.costOfDebtClamped && (
                      <span
                        className="rounded bg-amber-950/40 px-1.5 py-0.5 font-sans text-[10px] text-amber-300"
                        title={`BRL after-tax cost of debt clamped to 3%–15%; data-derived rate was ${fmtPct(assumptions.costOfDebtRaw, 2, currency)}.`}
                      >
                        clamped
                      </span>
                    )}
                  </dd>
                </>
              )}
              {typeof result.inputs.r === "number" && (
                <>
                  <dt>Cost of equity (r)</dt>
                  <dd className="text-right font-mono text-gray-300">{fmtPct(result.inputs.r, 2, currency)}</dd>
                </>
              )}
              {typeof result.inputs.wacc !== "number" && typeof result.inputs.r !== "number" && (
                <>
                  <dt>Cost of equity</dt>
                  <dd className="text-right font-mono text-gray-300">{fmtPct(assumptions.costOfEquity, 2, currency)}</dd>
                </>
              )}
              {typeof result.inputs.g1 === "number" && (
                <>
                  <dt>Initial growth (g1)</dt>
                  <dd className="flex items-center justify-end gap-1.5 font-mono text-gray-300">
                    {fmtPct(result.inputs.g1, 2, currency)}
                    {assumptions.growthSource === "capped_historical" && (
                      <span
                        className="rounded bg-gray-800 px-1.5 py-0.5 font-sans text-[10px] text-gray-300"
                        title="Initial growth was capped from historical rates to a maximum of 10% for long-term sustainability."
                      >
                        capped
                      </span>
                    )}
                    {assumptions.growthSource === "fallback" && (
                      <span
                        className="rounded bg-gray-800 px-1.5 py-0.5 font-sans text-[10px] text-gray-300"
                        title="Historical growth was unavailable; an estimated fallback growth assumption is used."
                      >
                        estimated
                      </span>
                    )}
                  </dd>
                </>
              )}
              {typeof result.inputs.g2 === "number" && (
                <>
                  <dt>Terminal growth (g2)</dt>
                  <dd className="text-right font-mono text-gray-300">{fmtPct(result.inputs.g2, 2, currency)}</dd>
                </>
              )}
            </dl>
          )}
          {result.assumptions?.includes("dividend_normalized_for_sustainability") && (
            <p className="mt-2 text-xs text-amber-400/90">
              Payout exceeded 100%; the dividend input uses the lower of DPS and trailing EPS.
            </p>
          )}
          {result.assumptions?.includes("fcf_above_5y_average") && result.detail && (
            <p className="mt-2 text-xs text-amber-400/90">
              {result.detail}
            </p>
          )}
          {result.assumptions?.includes("fcf_growth_trend") && result.detail && (
            <p className="mt-2 text-xs text-sky-300">
              {result.detail}
            </p>
          )}
          {result.sensitivity && (
            <SensitivityTable sensitivity={result.sensitivity} currency={currency} />
          )}
        </details>
      </td>
      <td className="px-2 py-2 text-right font-mono">{fmtCurrency(result.fairValue, currency)}</td>
      <td className={`px-2 py-2 text-right font-mono ${tone}`}>{fmtPct(variance, 1, currency)}</td>
    </tr>
  );
}
