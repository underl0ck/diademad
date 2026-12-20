import type {
  ModelResult,
  ConsensusFairValue,
  ConsensusLabel,
  HeadlineStatus,
  HeadlineWithheldReason,
  ModelCategory,
} from "./types";
import { classifyNaReason } from "./model-status";

type Ok = Extract<ModelResult, { status: "ok" }>;
type FamilyMedians = Record<ModelCategory, number | null>;

const FAMILIES: ModelCategory[] = [
  "cash_flow",
  "earnings",
  "multiple",
  "dividend",
  "asset",
  "market",
];

const INTRINSIC_FAMILIES: ModelCategory[] = [
  "cash_flow",
  "earnings",
  "multiple",
  "dividend",
  "asset",
];

export const SEVERE_DIVERGENCE_LOW = 0.5;
export const SEVERE_DIVERGENCE_HIGH = 2.0;

// Minimum number of intrinsic families required to surface a fair value
// when a currency mismatch is severe. A single family is not a consensus.
export const MIN_FAMILIES_FOR_SAFE_CONSENSUS = 2;

// A headline fair value needs at least two independent intrinsic families.
export const MIN_INTRINSIC_FAMILIES_FOR_HEADLINE = 2;

// Data Quality thresholds (share of intrinsic models with usable inputs).
// ratio = present / totalCount where present excludes missing_data/missing_peers.
export const DATA_QUALITY_HIGH_RATIO = 0.8;
export const DATA_QUALITY_MEDIUM_RATIO = 0.5;

// Model Agreement thresholds (max/min spread across positive ok intrinsic model values).
export const MODEL_AGREEMENT_HIGH_SPREAD = 1.5;
export const MODEL_AGREEMENT_MEDIUM_SPREAD = 3.0;

// Clamp bounds for the intrinsic fair value, expressed as multiples of price.
export const CLAMP_LOWER_MULTIPLE = 0.2;
export const CLAMP_UPPER_MULTIPLE = 5.0;

// Data Quality thresholds (share of intrinsic models with usable inputs).
// ratio = present / totalCount where present excludes missing_data/missing_peers.
export const DATA_QUALITY_HIGH_RATIO = 0.8;
export const DATA_QUALITY_MEDIUM_RATIO = 0.5;

// Model Agreement thresholds (max/min spread across positive ok intrinsic model values).
export const MODEL_AGREEMENT_HIGH_SPREAD = 1.5;
export const MODEL_AGREEMENT_MEDIUM_SPREAD = 3.0;

// Clamp bounds for the intrinsic fair value, expressed as multiples of price.
export const CLAMP_LOWER_MULTIPLE = 0.2;
export const CLAMP_UPPER_MULTIPLE = 5.0;

function headlineWithheldReasonsFor(
  consensusClamped: boolean,
  intrinsicFamilyCount: number,
): HeadlineWithheldReason[] {
  const reasons: HeadlineWithheldReason[] = [];
  if (consensusClamped) reasons.push("consensus_clamped");
  if (intrinsicFamilyCount < MIN_INTRINSIC_FAMILIES_FOR_HEADLINE) {
    reasons.push("insufficient_intrinsic_families");
  }
  return reasons;
}

function headlineStatusFor(reasons: HeadlineWithheldReason[]): HeadlineStatus {
  return reasons.length > 0 ? "withheld" : "ok";
}

function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function emptyFamilyMedians(): FamilyMedians {
  return {
    cash_flow: null,
    earnings: null,
    multiple: null,
    dividend: null,
    asset: null,
    market: null,
  };
}

function stdDevOf(values: number[]): number {
  if (values.length === 0) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

function dataQualityOf(
  excluded: ConsensusFairValue["excluded"],
  totalCount: number,
): ConsensusLabel {
  const missingInputs = excluded.filter(
    (e) => e.reasonCategory === "missing_data" || e.reasonCategory === "missing_peers",
  ).length;
  const present = totalCount - missingInputs;
  const ratio = totalCount > 0 ? present / totalCount : 0;
  return ratio > DATA_QUALITY_HIGH_RATIO ? "High"
    : ratio > DATA_QUALITY_MEDIUM_RATIO ? "Medium"
    : "Low";
}

function labelForSpread(spread: number): ConsensusLabel {
  return spread < MODEL_AGREEMENT_HIGH_SPREAD ? "High"
    : spread < MODEL_AGREEMENT_MEDIUM_SPREAD ? "Medium"
    : "Low";
}

function inverse(label: ConsensusLabel): ConsensusLabel {
  return label === "High" ? "Low" : label === "Low" ? "High" : "Medium";
}

export function buildConsensus(
  results: ModelResult[],
  currentPrice: number,
  opts?: { sector?: string; epsDivergenceRatio?: number },
): ConsensusFairValue {
  const ok = results.filter((r): r is Ok => r.status === "ok");
  const na = results.filter((r): r is Extract<ModelResult, { status: "n/a" }> => r.status === "n/a");
  const epsRatio = opts?.epsDivergenceRatio;
  const currencyMismatchSevere = epsRatio !== undefined
    && (epsRatio < SEVERE_DIVERGENCE_LOW || epsRatio > SEVERE_DIVERGENCE_HIGH);

  const excluded = na.map((r) => ({
    id: r.modelId,
    reason: r.reason,
    reasonCategory: r.reasonCategory ?? classifyNaReason(r.reason, r.detail),
  }));
  const intrinsicOk = ok.filter((r) => r.category !== "market");
  const includedModels = intrinsicOk.map((r) => r.modelId);
  const familyMedians = emptyFamilyMedians();
  const dataQuality = dataQualityOf(excluded, intrinsicOk.length + na.length);

  for (const family of FAMILIES) {
    familyMedians[family] = medianOf(
      ok.filter((r) => r.category === family).map((r) => r.fairValue),
    );
  }

  const intrinsicFamilyValues = INTRINSIC_FAMILIES
    .map((family) => familyMedians[family])
    .filter((value): value is number => value !== null);
  const marketExpectations = familyMedians.market;

  if (intrinsicFamilyValues.length === 0) {
    const intrinsicFamilyCount = 0;
    const intrinsicModelCount = intrinsicOk.length;
    const withheldReasons = headlineWithheldReasonsFor(false, intrinsicFamilyCount);
    return {
      fairValue: currencyMismatchSevere ? null : 0,
      intrinsicFairValue: currencyMismatchSevere ? null : 0,
      currencyMismatchSevere,
      currencyMismatchSafeSubset: false,
      marketExpectations,
      median: 0,
      mean: 0,
      stdDev: 0,
      spread: 0,
      certainty: "low",
      dataQuality: currencyMismatchSevere ? "Low" : dataQuality,
      modelAgreement: "Low",
      valuationUncertainty: "High",
      applicableCount: intrinsicOk.length,
      totalCount: intrinsicOk.length + na.length,
      varianceVsPrice: 0,
      includedModels,
      excluded,
      familyMedians,
      consensusClamped: false,
      rawIntrinsicMean: null,
      intrinsicFamilyCount,
      intrinsicModelCount,
      singleModelHeadline: intrinsicModelCount === 1,
      headlineStatus: headlineStatusFor(withheldReasons),
      headlineWithheldReasons: withheldReasons,
    };
  }

  const mean = intrinsicFamilyValues.reduce((a, b) => a + b, 0) / intrinsicFamilyValues.length;
  const median = medianOf(intrinsicFamilyValues) ?? 0;
  const stdDev = stdDevOf(intrinsicFamilyValues);
  const intrinsicFamilyCount = intrinsicFamilyValues.length;
  const intrinsicModelCount = intrinsicOk.length;

  const positiveValues = ok
    .filter((r) => r.category !== "market")
    .map((r) => r.fairValue)
    .filter((value) => value > 0);
  const spread = positiveValues.length > 0
    ? Math.max(...positiveValues) / Math.min(...positiveValues)
    : 1;
  const modelAgreement = positiveValues.length > 0 ? labelForSpread(spread) : "Low";
  const valuationUncertainty = inverse(modelAgreement);
  const certainty: "high" | "medium" | "low" =
    modelAgreement === "High" ? "high" : modelAgreement === "Medium" ? "medium" : "low";

  const lowerClampBound = CLAMP_LOWER_MULTIPLE * currentPrice;
  const upperClampBound = CLAMP_UPPER_MULTIPLE * currentPrice;
  const intrinsicFairValue = Math.max(lowerClampBound, Math.min(upperClampBound, mean));
  const consensusClamped = mean < lowerClampBound || mean > upperClampBound;
  const withheldReasons = headlineWithheldReasonsFor(consensusClamped, intrinsicFamilyCount);
  const varianceVsPrice = currentPrice > 0 ? (intrinsicFairValue - currentPrice) / currentPrice : 0;

  // When a currency mismatch is severe, only surface a fair value if the
  // safe subset spans enough families to be a meaningful consensus.
  const safeSubset = currencyMismatchSevere
    ? intrinsicFamilyValues.length >= MIN_FAMILIES_FOR_SAFE_CONSENSUS
    : false;

  return {
    fairValue: currencyMismatchSevere && !safeSubset ? null : intrinsicFairValue,
    intrinsicFairValue: currencyMismatchSevere && !safeSubset ? null : intrinsicFairValue,
    currencyMismatchSevere,
    currencyMismatchSafeSubset: safeSubset,
    marketExpectations,
    median,
    mean,
    stdDev,
    spread,
    certainty,
    dataQuality: currencyMismatchSevere ? "Low" : dataQuality,
    modelAgreement,
    valuationUncertainty,
    applicableCount: intrinsicOk.length,
    totalCount: intrinsicOk.length + na.length,
    varianceVsPrice: currencyMismatchSevere && !safeSubset ? 0 : varianceVsPrice,
    includedModels,
    excluded,
    familyMedians,
    consensusClamped,
    rawIntrinsicMean: mean,
    intrinsicFamilyCount,
    intrinsicModelCount,
    singleModelHeadline: intrinsicModelCount === 1,
    headlineStatus: headlineStatusFor(withheldReasons),
    headlineWithheldReasons: withheldReasons,
  };
}
