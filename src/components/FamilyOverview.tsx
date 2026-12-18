import type { ConsensusFairValue, ModelResult } from "../lib/valuation/types";
import { fmtCurrency } from "../lib/format";

const FAMILY_ORDER: (keyof ConsensusFairValue["familyMedians"])[] = [
  "cash_flow",
  "earnings",
  "multiple",
  "dividend",
  "asset",
];

const FAMILY_LABELS: Record<string, string> = {
  cash_flow: "Cash Flow",
  earnings: "Earnings",
  multiple: "Multiple",
  dividend: "Dividend",
  asset: "Asset",
};

export function FamilyOverview({
  consensus,
  currency,
  results,
}: {
  consensus: ConsensusFairValue;
  currency: string;
  results: ModelResult[];
}) {
  const families = FAMILY_ORDER.filter(
    (family) => consensus.familyMedians[family] !== null,
  );

  return (
    <div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {families.map((family) => {
          const value = consensus.familyMedians[family];
          const modelCount = results.filter(
            (result) => result.category === family && result.status === "ok",
          ).length;
          return (
            <div key={family} className="rounded p-3">
              <div className="text-[10px] font-medium uppercase tracking-wider text-gray-500">
                {FAMILY_LABELS[family]}
              </div>
              {value != null ? (
                <div className="mt-1 text-xl font-mono text-gray-100">{fmtCurrency(value, currency)}</div>
              ) : (
                <div className="mt-1 text-xl font-mono text-gray-500">N/A</div>
              )}
              <div className="mt-1 text-[10px] text-gray-500">
                {modelCount} {modelCount === 1 ? "model" : "models"}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-gray-500">
        Diademad evaluates this company using independent valuation families, then equal-weights them.
        Market expectations (analysts) are shown separately.
      </p>
    </div>
  );
}
