import type { ConsensusLabel } from "../lib/valuation/types";

const DATA_QUALITY_TITLES: Record<ConsensusLabel, string> = {
  High: "Financial data retrieved cleanly from source",
  Medium: "Minor data quality issues — see data warnings",
  Low: "Significant data quality issues — interpret with caution",
};

const MODEL_AGREEMENT_TITLES: Record<ConsensusLabel, string> = {
  High: "Models produce similar fair values",
  Medium: "Some spread between model families",
  Low: "Models disagree widely",
};

export function dataQualityTooltip(label: ConsensusLabel): string {
  return DATA_QUALITY_TITLES[label];
}

export function modelAgreementTooltip(label: ConsensusLabel): string {
  return MODEL_AGREEMENT_TITLES[label];
}
