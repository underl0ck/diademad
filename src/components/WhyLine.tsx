import { whyLine } from "../lib/whyLine";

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
    <p className="mt-1 text-[11px] leading-relaxed text-gray-400" aria-label={result.text}>
      {result.text}
    </p>
  );
}
