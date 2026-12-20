import type { RangeBarGeometry } from "../lib/rangeBar";
import { fmtCurrency } from "../lib/format";

interface Props {
  geometry: RangeBarGeometry;
  currency: string;
  modelAgreement?: "High" | "Medium" | "Low";
}

const FAIR_COLOR = "bg-green-500";
const FAIR_COLOR_NEUTRAL = "bg-gray-400";
const PRICE_COLOR = "bg-blue-500";

export function RangeBar({ geometry, currency, modelAgreement }: Props) {
  const { ticks, pricePosition, labels } = geometry;
  const fairValueNeutral = modelAgreement === "Low";

  return (
    <div className="mt-2 text-xs text-gray-400" aria-label={rangeBarAriaLabel(geometry)}>
      <div className="flex items-end gap-1 mb-1">
        <span className="text-[10px]">{labels.low}</span>
        <span className="flex-1 text-[10px] text-right">{labels.high}</span>
      </div>
      <div className="relative h-2 w-full">
        <div className="absolute left-0 top-0.5 right-0 bottom-0.5 bg-gray-700/30 rounded" />
        {ticks.map((tick) => (
          <div
            key={tick.family}
            className="absolute top-0 bottom-0 w-0.5 bg-gray-500"
            style={{ left: `${tick.position * 100}%` }}
            title={`${tick.family}: ${fmtCurrency(tick.value, currency)}`}
          />
        ))}
        {geometry.fairValuePosition != null && (
          <div
            className={`absolute -top-1 -bottom-1 w-1.5 rounded ${fairValueNeutral ? FAIR_COLOR_NEUTRAL : FAIR_COLOR}`}
            style={{ left: `${geometry.fairValuePosition * 100}%` }}
            title={`Intrinsic fair value: ${labels.fairValue}`}
          />
        )}
        {pricePosition != null && (
          <div
            className={`absolute -top-1 -bottom-1 w-1.5 rounded ${PRICE_COLOR}`}
            style={{ left: `${pricePosition * 100}%` }}
            title={`Current market price: ${labels.price}`}
          />
        )}
      </div>
    </div>
  );
}

function rangeBarAriaLabel(geometry: RangeBarGeometry): string {
  const parts: string[] = [];
  parts.push(`Family medians range from ${geometry.labels.low} to ${geometry.labels.high}.`);
  if (geometry.fairValue) {
    parts.push(`Intrinsic fair value is ${geometry.labels.fairValue}.`);
  }
  if (geometry.price) {
    parts.push(`Current market price is ${geometry.price}.`);
  }
  return parts.join(" ");
}
