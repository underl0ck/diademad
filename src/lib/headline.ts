import type { ConsensusFairValue } from "./valuation/types";

export type HeadlineDecision = {
  status: "ok" | "withheld";
  reasonText: string | null;
  tone: "neutral" | "bull" | "bear";
  showNumber: boolean;
};

function reasonTextFor(reasons: ConsensusFairValue["headlineWithheldReasons"]): string {
  return reasons
    .map((reason) =>
      reason === "consensus_clamped"
        ? "Models disagree too widely"
        : "Not enough independent models",
    )
    .join(" and ");
}

export function headlineDecision(
  consensus: ConsensusFairValue,
  currentPrice?: number,
): HeadlineDecision {
  const status =
    consensus.headlineStatus ?? (consensus.consensusClamped === true ? "withheld" : "ok");
  const withheld = status === "withheld";
  const hasIntrinsic =
    consensus.intrinsicFairValue !== null && consensus.intrinsicFairValue > 0;
  const upside = currentPrice != null ? consensus.varianceVsPrice >= 0 : false;

  if (withheld) {
    return {
      status: "withheld",
      reasonText: reasonTextFor(consensus.headlineWithheldReasons ?? []),
      tone: "neutral",
      showNumber: false,
    };
  }

  if (!hasIntrinsic) {
    return { status: "ok", reasonText: null, tone: "neutral", showNumber: false };
  }

  const tone =
    consensus.modelAgreement === "Low" ? "neutral" : upside ? "bull" : "bear";
  return { status: "ok", reasonText: null, tone, showNumber: true };
}
