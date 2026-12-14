import type { ConsensusFairValue } from "../lib/valuation/types";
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
}: {
  consensus: ConsensusFairValue;
  currency: string;
}) {
  const families = FAMILY_ORDER.filter(
    (family) => consensus.familyMedians[family] !== null,
  );

  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">Valuation families</h2>
      </div>
      <div className="p-4">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {families.map((family) => {
            const value = consensus.familyMedians[family];
            return (
              <div key={family} className="rounded border border-gray-800 p-3">
                <div className="text-xs uppercase tracking-wide text-gray-500 mb-1">
                  {FAMILY_LABELS[family]}
                </div>
                {value != null ? (
                  <div className="text-lg font-mono text-gray-100">{fmtCurrency(value, currency)}</div>
                ) : (
                  <div className="text-lg font-mono text-gray-500">N/A</div>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-gray-500">
          Diademad evaluates this company using independent valuation families, then equal-weights them.
          Market expectations (analysts) are shown separately.
        </p>
      </div>
    </section>
  );
}
