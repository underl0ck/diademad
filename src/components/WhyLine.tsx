import { whyLine, joinFamilies } from "../lib/whyLine";
import { fmtCurrency } from "../lib/format";

interface Props {
  familyMedians: Record<string, number | null>;
  currency: string;
}

export function WhyLine({ familyMedians, currency }: Props) {
  const intrinsicCount = Object.values(familyMedians).filter(
    (v): v is number => typeof v === "number" && v > 0,
  ).length;
  if (intrinsicCount < 2) return null;

  const result = whyLine(familyMedians, currency);
  if (!result) return null;

  return (
    <div className="mt-1 text-[11px] leading-relaxed text-gray-400" aria-label={result.text}>
      {result.groups.map((g, i) => {
        const names = joinFamilies(g.families);
        const low = fmtCurrency(g.low, currency);
        const high = fmtCurrency(g.high, currency);
        const range = low === high ? low : `${low} to ${high}`;
        return (
          <div key={i} className="whitespace-nowrap">
            {names}: {range}
          </div>
        );
      })}
    </div>
  );
}
