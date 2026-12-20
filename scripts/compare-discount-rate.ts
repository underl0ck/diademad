import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  ConsensusFairValue,
  Fundamentals,
  HeadlineStatus,
  HeadlineWithheldReason,
  ModelCategory,
  ModelId,
  ModelResult,
} from "../src/lib/valuation/types";
import { attachAssumptions } from "../src/lib/valuation/assumptions";
import { applyMacroAssumptions } from "../src/lib/valuation/rates";
import { runTickerModels } from "../worker/lib/valuation";
import { buildConsensus } from "../src/lib/valuation/consensus";

export const SELIC_REFERENCE = 0.1375;
export const SCHEMA_VERSION = 2;
export const HARNESS_NAME = "compare-discount-rate";

export const PANEL_TICKERS = [
  "WEGE3",
  "GRND3",
  "ITUB4",
  "BBAS3",
  "BBDC4",
  "ITSA4",
  "PETR4",
  "VALE3",
  "SUZB3",
  "GGBR4",
  "ABEV3",
  "JBSS3",
  "MGLU3",
  "LREN3",
  "RENT3",
  "EGIE3",
  "RADL3",
  "EMBJ3",
] as const;

export type PanelTicker = (typeof PANEL_TICKERS)[number];

export const ALL_FAMILIES: ModelCategory[] = [
  "cash_flow",
  "earnings",
  "multiple",
  "dividend",
  "asset",
  "market",
];

export const INTRINSIC_FAMILIES: ModelCategory[] = [
  "cash_flow",
  "earnings",
  "multiple",
  "dividend",
  "asset",
];

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_FIXTURE_DIR = path.join(SCRIPT_DIR, "fixtures", "discount-rate-panel");
export const DEFAULT_OUTPUT_PATH = path.join(SCRIPT_DIR, "output", "baseline-discount-rate-v33.json");

type RawBetaFields = {
  rawBeta?: number | null;
  betaRaw?: number | null;
};

export type FrozenFundamentals = Fundamentals & RawBetaFields;

export type IntrinsicModelValue = {
  modelId: ModelId;
  modelName: string;
  category: ModelCategory;
  fairValue: number;
};

export type FamilyModelCount = {
  total: number;
  ok: number;
  na: number;
};

export type BaselineFlags = {
  rdAboveRe: boolean;
  waccAboveRe: boolean;
  reAtOrBelowSelic: boolean;
};

export type TickerCoverage = {
  intrinsic_ok_families: number;
  intrinsic_ok_models: number;
  single_model_headline: boolean;
};

export type CoverageComparison = {
  ticker: string;
  before: TickerCoverage;
  after: TickerCoverage;
};

export type ConsensusClampComparison = {
  ticker: string;
  before: boolean;
  after: boolean;
};

export type HeadlineStatusComparison = {
  ticker: string;
  before: HeadlineStatus | null;
  after: HeadlineStatus | null;
  beforeReasons: HeadlineWithheldReason[];
  afterReasons: HeadlineWithheldReason[];
};

export type BaselineTickerRow = {
  ticker: string;
  source: Fundamentals["source"];
  asOf: string;
  price: number;
  riskFreeRate: number;
  rawBeta: number | null;
  clampedBeta: number;
  equityRiskPremium: number;
  costOfEquity: number;
  costOfDebtRaw: number;
  costOfDebt: number;
  costOfDebtWasClamped: boolean;
  effectiveTaxRate: number;
  wacc: number;
  terminalGrowth: number;
  initialGrowth: number;
  growthSource: string;
  familyMedians: ConsensusFairValue["familyMedians"];
  intrinsicFairValue: number | null;
  consensus_clamped?: boolean;
  consensusClamped?: boolean;
  headlineStatus?: HeadlineStatus;
  headlineWithheldReasons?: HeadlineWithheldReason[];
  familyDispersion: number | null;
  modelCounts: Record<ModelCategory, FamilyModelCount>;
  naReasonCounts: Record<string, number>;
  warnings: string[];
  flags: BaselineFlags;
  intrinsicModels: IntrinsicModelValue[];
  coverage?: TickerCoverage;
};

export type BaselineOutput = {
  schemaVersion: number;
  harness: string;
  pipelineCacheKey: string;
  selicReference: number;
  generatedAt: string;
  panel: string[];
  missingTickers: string[];
  tickers: BaselineTickerRow[];
};

export type Outlier = {
  modelId: ModelId;
  modelName: string;
  fairValue: number;
  consensus: number;
  multiple: number;
  direction: "above_2x" | "below_0_5x";
};

export type DispersionChange = {
  ticker: string;
  before: number | null;
  after: number | null;
  delta: number | null;
  percentChange: number | null;
};

export type SignFlip = {
  ticker: string;
  beforeSign: -1 | 0 | 1 | null;
  afterSign: -1 | 0 | 1 | null;
  beforeFairValue: number | null;
  afterFairValue: number | null;
  priceBefore: number;
  priceAfter: number;
};

export type InvariantViolationChange = {
  ticker: string;
  before: string[];
  after: string[];
  added: string[];
  resolved: string[];
};

export type BaselineComparison = {
  beforeSchemaVersion: number;
  afterSchemaVersion: number;
  commonTickers: string[];
  onlyInBefore: string[];
  onlyInAfter: string[];
  dispersionChanges: DispersionChange[];
  averageDispersionDelta: number | null;
  signFlips: SignFlip[];
  outliers: {
    before: Array<{ ticker: string; items: Outlier[] }>;
    after: Array<{ ticker: string; items: Outlier[] }>;
    added: Array<{ ticker: string; item: Outlier }>;
    resolved: Array<{ ticker: string; item: Outlier }>;
  };
  invariantViolations: InvariantViolationChange[];
  coverage: CoverageComparison[];
  consensusClamp: ConsensusClampComparison[];
  headlineStatus: HeadlineStatusComparison[];
};

export function loadPanelFixtures(fixtureDir = DEFAULT_FIXTURE_DIR): {
  fixtures: Array<{ ticker: string; fundamentals: FrozenFundamentals }>;
  missingTickers: string[];
} {
  const fixtures: Array<{ ticker: string; fundamentals: FrozenFundamentals }> = [];
  const missingTickers: string[] = [];

  for (const ticker of PANEL_TICKERS) {
    const fixturePath = path.join(fixtureDir, `${ticker}.json`);
    if (!fs.existsSync(fixturePath)) {
      missingTickers.push(ticker);
      continue;
    }
    const parsed = JSON.parse(fs.readFileSync(fixturePath, "utf8")) as FrozenFundamentals;
    if (parsed.ticker !== ticker) {
      throw new Error(`Fixture ${fixturePath} has ticker ${String(parsed.ticker)}, expected ${ticker}`);
    }
    fixtures.push({ ticker, fundamentals: parsed });
  }

  return { fixtures, missingTickers };
}

function medianOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function rawBetaOf(fundamentals: FrozenFundamentals): number | null {
  const value = fundamentals.rawBeta ?? fundamentals.betaRaw;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

export function familyDispersionOf(familyMedians: ConsensusFairValue["familyMedians"]): number | null {
  const values = INTRINSIC_FAMILIES
    .map((family) => familyMedians[family])
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (values.length < 2) return null;
  const median = medianOf(values);
  if (median == null || median === 0) return null;
  return (Math.max(...values) - Math.min(...values)) / median;
}

function countModelsByFamily(results: ModelResult[]): Record<ModelCategory, FamilyModelCount> {
  return ALL_FAMILIES.reduce(
    (acc, family) => {
      const inFamily = results.filter((result) => result.category === family);
      acc[family] = {
        total: inFamily.length,
        ok: inFamily.filter((result) => result.status === "ok").length,
        na: inFamily.filter((result) => result.status === "n/a").length,
      };
      return acc;
    },
    {} as Record<ModelCategory, FamilyModelCount>,
  );
}

export function coverageForRow(row: BaselineTickerRow): TickerCoverage {
  if (row.coverage) return row.coverage;
  const okIntrinsic = row.intrinsicModels.filter((model) => model.category !== "market");
  const families = new Set(okIntrinsic.map((model) => model.category));
  return {
    intrinsic_ok_families: families.size,
    intrinsic_ok_models: okIntrinsic.length,
    single_model_headline: okIntrinsic.length === 1,
  };
}

export function consensusClampedForRow(row: BaselineTickerRow): boolean {
  if (typeof row.consensus_clamped === "boolean") return row.consensus_clamped;
  if (row.intrinsicFairValue == null || !Number.isFinite(row.price)) return false;
  const familyMedians = row.familyMedians;
  if (!familyMedians) return false;
  const values = INTRINSIC_FAMILIES
    .map((family) => familyMedians[family])
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (values.length === 0) return false;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const clamped = Math.max(0.2 * row.price, Math.min(5 * row.price, mean));
  return mean !== clamped;
}

function coverageFromResults(results: ModelResult[]): TickerCoverage {
  const okIntrinsic = results.filter(
    (result): result is Extract<ModelResult, { status: "ok" }> =>
      result.status === "ok" && result.category !== "market",
  );
  const families = new Set(okIntrinsic.map((result) => result.category));
  return {
    intrinsic_ok_families: families.size,
    intrinsic_ok_models: okIntrinsic.length,
    single_model_headline: okIntrinsic.length === 1,
  };
}

function countNaReasons(results: ModelResult[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const result of results) {
    if (result.status !== "n/a") continue;
    counts[result.reason] = (counts[result.reason] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

export function evaluateFixture(fundamentals: FrozenFundamentals): BaselineTickerRow {
  const withAssumptions: Fundamentals = attachAssumptions(applyMacroAssumptions(fundamentals));
  const results = runTickerModels(fundamentals.ticker, withAssumptions);
  const consensus = buildConsensus(results, fundamentals.currentPrice, {
    sector: fundamentals.sector,
    epsDivergenceRatio: fundamentals.epsDivergence?.ratio,
  });
  const assumptions = withAssumptions.assumptions;
  if (!assumptions) throw new Error(`Missing assumptions for ${fundamentals.ticker}`);

  const intrinsicModels: IntrinsicModelValue[] = results
    .filter(
      (result): result is Extract<ModelResult, { status: "ok" }> =>
        result.status === "ok" && result.category !== "market",
    )
    .map((result) => ({
      modelId: result.modelId,
      modelName: result.modelName,
      category: result.category,
      fairValue: result.fairValue,
    }));

  const flags: BaselineFlags = {
    rdAboveRe: assumptions.costOfDebtApplicable && assumptions.costOfDebt > assumptions.costOfEquity,
    waccAboveRe: assumptions.wacc > assumptions.costOfEquity,
    reAtOrBelowSelic: assumptions.costOfEquity <= SELIC_REFERENCE,
  };

  return {
    ticker: fundamentals.ticker,
    source: fundamentals.source,
    asOf: fundamentals.asOf,
    price: fundamentals.currentPrice,
    riskFreeRate: assumptions.riskFreeRate,
    rawBeta: rawBetaOf(fundamentals),
    clampedBeta: assumptions.beta,
    equityRiskPremium: assumptions.equityRiskPremium,
    costOfEquity: assumptions.costOfEquity,
    costOfDebtRaw: assumptions.costOfDebtRaw,
    costOfDebt: assumptions.costOfDebt,
    costOfDebtWasClamped: assumptions.costOfDebtClamped,
    effectiveTaxRate: fundamentals.effectiveTaxRate,
    wacc: assumptions.wacc,
    terminalGrowth: assumptions.terminalGrowth,
    initialGrowth: assumptions.initialGrowth,
    growthSource: assumptions.growthSource,
    familyMedians: consensus.familyMedians,
    intrinsicFairValue: consensus.intrinsicFairValue,
    consensus_clamped:
      consensus.intrinsicFairValue != null && consensus.intrinsicFairValue !== consensus.mean,
    consensusClamped: consensus.consensusClamped,
    headlineStatus: consensus.headlineStatus,
    headlineWithheldReasons: consensus.headlineWithheldReasons,
    familyDispersion: familyDispersionOf(consensus.familyMedians),
    modelCounts: countModelsByFamily(results),
    naReasonCounts: countNaReasons(results),
    warnings: withAssumptions.dataWarnings ? [...withAssumptions.dataWarnings] : [],
    flags,
    intrinsicModels,
    coverage: coverageFromResults(results),
  };
}

export function buildBaseline(options: {
  fixtureDir?: string;
  generatedAt?: string;
} = {}): BaselineOutput {
  const { fixtures, missingTickers } = loadPanelFixtures(options.fixtureDir);
  return {
    schemaVersion: SCHEMA_VERSION,
    harness: HARNESS_NAME,
    pipelineCacheKey: "v33:valuation",
    selicReference: SELIC_REFERENCE,
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    panel: [...PANEL_TICKERS],
    missingTickers,
    tickers: fixtures.map(({ fundamentals }) => evaluateFixture(fundamentals)),
  };
}

export function writeBaseline(outputPath: string, baseline: BaselineOutput): void {
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(baseline, null, 2)}\n`);
}

function signOf(value: number | null): -1 | 0 | 1 | null {
  if (value == null || !Number.isFinite(value)) return null;
  return value > 0 ? 1 : value < 0 ? -1 : 0;
}

function outliersForRow(row: BaselineTickerRow): Outlier[] {
  const consensus = row.intrinsicFairValue;
  if (consensus == null || !Number.isFinite(consensus) || consensus <= 0) return [];
  const outliers: Outlier[] = [];
  for (const model of row.intrinsicModels) {
    if (!Number.isFinite(model.fairValue) || model.fairValue <= 0) continue;
    const multiple = model.fairValue / consensus;
    if (multiple > 2) {
      outliers.push({
        modelId: model.modelId,
        modelName: model.modelName,
        fairValue: model.fairValue,
        consensus,
        multiple,
        direction: "above_2x",
      });
    } else if (multiple < 0.5) {
      outliers.push({
        modelId: model.modelId,
        modelName: model.modelName,
        fairValue: model.fairValue,
        consensus,
        multiple,
        direction: "below_0_5x",
      });
    }
  }
  return outliers.sort((a, b) => a.modelId.localeCompare(b.modelId));
}

export function invariantViolationsForRow(row: BaselineTickerRow): string[] {
  const violations: string[] = [];
  if (row.flags.rdAboveRe) violations.push("rd_above_re");
  if (row.flags.waccAboveRe) violations.push("wacc_above_re");
  if (row.flags.reAtOrBelowSelic) violations.push("re_at_or_below_selic");
  if (row.costOfEquity <= row.riskFreeRate) violations.push("cost_of_equity_at_or_below_risk_free");
  if (Number.isFinite(row.terminalGrowth) && Number.isFinite(row.wacc) && row.terminalGrowth >= row.wacc) {
    violations.push("terminal_growth_at_or_above_wacc");
  }
  if (Number.isFinite(row.terminalGrowth) && row.terminalGrowth >= row.costOfEquity) {
    violations.push("terminal_growth_at_or_above_cost_of_equity");
  }
  return violations;
}

function rowKey(ticker: string, modelId: ModelId): string {
  return `${ticker}:${modelId}`;
}

export function compareBaselines(before: BaselineOutput, after: BaselineOutput): BaselineComparison {
  const beforeByTicker = new Map(before.tickers.map((row) => [row.ticker, row]));
  const afterByTicker = new Map(after.tickers.map((row) => [row.ticker, row]));
  const commonTickers = [...beforeByTicker.keys()].filter((ticker) => afterByTicker.has(ticker));
  const onlyInBefore = [...beforeByTicker.keys()].filter((ticker) => !afterByTicker.has(ticker));
  const onlyInAfter = [...afterByTicker.keys()].filter((ticker) => !beforeByTicker.has(ticker));

  const dispersionChanges: DispersionChange[] = [];
  const signFlips: SignFlip[] = [];
  const outliersBefore: Array<{ ticker: string; items: Outlier[] }> = [];
  const outliersAfter: Array<{ ticker: string; items: Outlier[] }> = [];
  const addedOutliers: Array<{ ticker: string; item: Outlier }> = [];
  const resolvedOutliers: Array<{ ticker: string; item: Outlier }> = [];
  const invariantViolations: InvariantViolationChange[] = [];
  const coverage: CoverageComparison[] = [];
  const consensusClamp: ConsensusClampComparison[] = [];
  const headlineStatus: HeadlineStatusComparison[] = [];

  for (const ticker of commonTickers) {
    const b = beforeByTicker.get(ticker)!;
    const a = afterByTicker.get(ticker)!;

    const delta =
      b.familyDispersion != null && a.familyDispersion != null
        ? a.familyDispersion - b.familyDispersion
        : null;
    const percentChange =
      b.familyDispersion != null && b.familyDispersion !== 0 && a.familyDispersion != null
        ? (a.familyDispersion - b.familyDispersion) / Math.abs(b.familyDispersion)
        : null;
    dispersionChanges.push({
      ticker,
      before: b.familyDispersion,
      after: a.familyDispersion,
      delta,
      percentChange,
    });

    const beforeSign = signOf(b.intrinsicFairValue == null ? null : b.intrinsicFairValue - b.price);
    const afterSign = signOf(a.intrinsicFairValue == null ? null : a.intrinsicFairValue - a.price);
    if (beforeSign !== afterSign && beforeSign != null && afterSign != null) {
      signFlips.push({
        ticker,
        beforeSign,
        afterSign,
        beforeFairValue: b.intrinsicFairValue,
        afterFairValue: a.intrinsicFairValue,
        priceBefore: b.price,
        priceAfter: a.price,
      });
    }

    const bOut = outliersForRow(b);
    const aOut = outliersForRow(a);
    outliersBefore.push({ ticker, items: bOut });
    outliersAfter.push({ ticker, items: aOut });
    const bKeys = new Set(bOut.map((item) => item.modelId));
    const aKeys = new Set(aOut.map((item) => item.modelId));
    for (const item of aOut) {
      if (!bKeys.has(item.modelId)) addedOutliers.push({ ticker, item });
    }
    for (const item of bOut) {
      if (!aKeys.has(item.modelId)) resolvedOutliers.push({ ticker, item });
    }

    const bViolations = invariantViolationsForRow(b);
    const aViolations = invariantViolationsForRow(a);
    invariantViolations.push({
      ticker,
      before: bViolations,
      after: aViolations,
      added: aViolations.filter((v) => !bViolations.includes(v)),
      resolved: bViolations.filter((v) => !aViolations.includes(v)),
    });
    coverage.push({
      ticker,
      before: coverageForRow(b),
      after: coverageForRow(a),
    });
    consensusClamp.push({
      ticker,
      before: consensusClampedForRow(b),
      after: consensusClampedForRow(a),
    });
    headlineStatus.push({
      ticker,
      before: b.headlineStatus ?? null,
      after: a.headlineStatus ?? null,
      beforeReasons: b.headlineWithheldReasons ?? [],
      afterReasons: a.headlineWithheldReasons ?? [],
    });
  }

  const deltas = dispersionChanges
    .map((change) => change.delta)
    .filter((value): value is number => value != null && Number.isFinite(value));

  return {
    beforeSchemaVersion: before.schemaVersion,
    afterSchemaVersion: after.schemaVersion,
    commonTickers,
    onlyInBefore,
    onlyInAfter,
    dispersionChanges,
    averageDispersionDelta:
      deltas.length > 0 ? deltas.reduce((sum, value) => sum + value, 0) / deltas.length : null,
    signFlips,
    outliers: {
      before: outliersBefore,
      after: outliersAfter,
      added: addedOutliers,
      resolved: resolvedOutliers,
    },
    invariantViolations,
    coverage,
    consensusClamp,
    headlineStatus,
  };
}

function fmtNum(value: number | null, digits = 4): string {
  if (value == null || !Number.isFinite(value)) return "n/a";
  return value.toFixed(digits);
}

function fmtPct(value: number | null, digits = 2): string {
  if (value == null || !Number.isFinite(value)) return "n/a";
  return `${(value * 100).toFixed(digits)}%`;
}

function signLabel(sign: number | null): string {
  if (sign == null) return "n/a";
  return sign > 0 ? "positive" : sign < 0 ? "negative" : "zero";
}

export function formatComparisonReport(comparison: BaselineComparison): string {
  const lines: string[] = [];
  lines.push("# Discount-rate baseline comparison");
  lines.push("");
  lines.push(`Common tickers: ${comparison.commonTickers.length}`);
  if (comparison.onlyInBefore.length > 0) {
    lines.push(`Only in before: ${comparison.onlyInBefore.join(", ")}`);
  }
  if (comparison.onlyInAfter.length > 0) {
    lines.push(`Only in after: ${comparison.onlyInAfter.join(", ")}`);
  }

  lines.push("");
  lines.push("## Family dispersion change ((max-min)/median across intrinsic families)");
  lines.push("");
  lines.push("| Ticker | Before | After | Delta | Percent change |");
  lines.push("|---|---:|---:|---:|---:|");
  for (const change of comparison.dispersionChanges) {
    lines.push(
      `| ${change.ticker} | ${fmtNum(change.before)} | ${fmtNum(change.after)} | ${fmtNum(change.delta)} | ${fmtPct(change.percentChange)} |`,
    );
  }
  lines.push("");
  lines.push(`Average dispersion delta: ${fmtNum(comparison.averageDispersionDelta)}`);

  lines.push("");
  lines.push("## Sign flips of (intrinsic fair value - price)");
  lines.push("");
  if (comparison.signFlips.length === 0) {
    lines.push("- None");
  } else {
    lines.push("| Ticker | Before sign | After sign | Before FV | After FV | Price before | Price after |");
    lines.push("|---|---|---|---:|---:|---:|---:|");
    for (const flip of comparison.signFlips) {
      lines.push(
        `| ${flip.ticker} | ${signLabel(flip.beforeSign)} | ${signLabel(flip.afterSign)} | ${fmtNum(flip.beforeFairValue, 2)} | ${fmtNum(flip.afterFairValue, 2)} | ${fmtNum(flip.priceBefore, 2)} | ${fmtNum(flip.priceAfter, 2)} |`,
      );
    }
  }

  lines.push("");
  lines.push("## Outliers (>2x or <0.5x intrinsic consensus, intrinsic models only)");
  lines.push("");
  lines.push(`- Before outliers: ${comparison.outliers.before.reduce((sum, entry) => sum + entry.items.length, 0)}`);
  lines.push(`- After outliers: ${comparison.outliers.after.reduce((sum, entry) => sum + entry.items.length, 0)}`);
  if (comparison.outliers.added.length === 0 && comparison.outliers.resolved.length === 0) {
    lines.push("- Outlier membership unchanged");
  } else {
    for (const added of comparison.outliers.added) {
      lines.push(
        `- Added: ${added.ticker} ${added.item.modelId} (${fmtNum(added.item.multiple, 2)}x ${added.item.direction})`,
      );
    }
    for (const resolved of comparison.outliers.resolved) {
      lines.push(
        `- Resolved: ${resolved.ticker} ${resolved.item.modelId} (was ${fmtNum(resolved.item.multiple, 2)}x ${resolved.item.direction})`,
      );
    }
  }

  lines.push("");
  lines.push("## Invariant violations");
  lines.push("");
  const changes = comparison.invariantViolations.filter(
    (entry) => entry.before.length > 0 || entry.after.length > 0,
  );
  if (changes.length === 0) {
    lines.push("- None");
  } else {
    lines.push("| Ticker | Before | After | Added | Resolved |");
    lines.push("|---|---|---|---|---|");
    for (const entry of changes) {
      lines.push(
        `| ${entry.ticker} | ${entry.before.join(", ") || "-"} | ${entry.after.join(", ") || "-"} | ${entry.added.join(", ") || "-"} | ${entry.resolved.join(", ") || "-"} |`,
      );
    }
  }
  lines.push("");
  lines.push("## Coverage (intrinsic families/models with at least one ok model)");
  lines.push("");
  if (comparison.coverage.length === 0) {
    lines.push("- None");
  } else {
    lines.push("| Ticker | Before families | Before models | Before single-model | After families | After models | After single-model |");
    lines.push("|---|---:|---:|---|---:|---:|---|");
    for (const entry of comparison.coverage) {
      lines.push(
        `| ${entry.ticker} | ${entry.before.intrinsic_ok_families} | ${entry.before.intrinsic_ok_models} | ${entry.before.single_model_headline ? "yes" : "no"} | ${entry.after.intrinsic_ok_families} | ${entry.after.intrinsic_ok_models} | ${entry.after.single_model_headline ? "yes" : "no"} |`,
      );
    }
  }
  lines.push("");
  lines.push("## Consensus clamp ([0.2x, 5x] of price)");
  lines.push("");
  if (comparison.consensusClamp.length === 0) {
    lines.push("- None");
  } else {
    lines.push("| Ticker | Before | After |");
    lines.push("|---|---|---|");
    for (const entry of comparison.consensusClamp) {
      lines.push(
        `| ${entry.ticker} | ${entry.before ? "clamped" : "not clamped"} | ${entry.after ? "clamped" : "not clamped"} |`,
      );
    }
  }

  lines.push("");
  lines.push("## Headline status (withheld when clamped or <2 intrinsic families)");
  lines.push("");
  if (comparison.headlineStatus.length === 0) {
    lines.push("- None");
  } else {
    lines.push(
      "| Ticker | Before | After | Before reasons | After reasons |",
    );
    lines.push("|---|---|---|---|---|");
    for (const entry of comparison.headlineStatus) {
      lines.push(
        `| ${entry.ticker} | ${entry.before ?? "n/a"} | ${entry.after ?? "n/a"} | ${entry.beforeReasons.join(", ") || "-"} | ${entry.afterReasons.join(", ") || "-"} |`,
      );
    }
  }
  lines.push("");
  lines.push("No price-proximity or external-target proximity metric is computed or reported.");
  return lines.join("\n");
}

export type CliOptions =
  | { mode: "baseline"; outputPath: string; fixtureDir: string }
  | { mode: "compare"; beforePath: string; afterPath: string }
  | { mode: "help" };

export function parseCliArgs(argv: string[]): CliOptions {
  if (argv.length === 0) {
    return { mode: "baseline", outputPath: DEFAULT_OUTPUT_PATH, fixtureDir: DEFAULT_FIXTURE_DIR };
  }
  if (argv[0] === "--help" || argv[0] === "-h") {
    return { mode: "help" };
  }
  if (argv[0] === "--output") {
    if (argv.length !== 2) {
      throw new Error("Usage: compare-discount-rate.ts --output <baseline.json>");
    }
    return { mode: "baseline", outputPath: argv[1], fixtureDir: DEFAULT_FIXTURE_DIR };
  }
  if (argv[0] === "--compare") {
    if (argv.length !== 3) {
      throw new Error("Usage: compare-discount-rate.ts --compare <before.json> <after.json>");
    }
    return { mode: "compare", beforePath: argv[1], afterPath: argv[2] };
  }
  throw new Error(`Unknown arguments: ${argv.join(" ")}`);
}

export function runCli(argv: string[]): string {
  const options = parseCliArgs(argv);
  if (options.mode === "help") {
    const help = [
      "Usage:",
      "  compare-discount-rate.ts                      generate baseline-discount-rate-v33.json",
      "  compare-discount-rate.ts --output <path>      generate baseline to a specific path",
      "  compare-discount-rate.ts --compare A.json B.json",
      "",
      "Offline only: loads frozen Fundamentals fixtures; no network/DB writes.",
    ].join("\n");
    return help;
  }
  if (options.mode === "baseline") {
    const baseline = buildBaseline({ fixtureDir: options.fixtureDir });
    writeBaseline(options.outputPath, baseline);
    return `Wrote ${baseline.tickers.length} tickers to ${options.outputPath}; missing: ${baseline.missingTickers.join(", ") || "none"}`;
  }
  const before = JSON.parse(fs.readFileSync(options.beforePath, "utf8")) as BaselineOutput;
  const after = JSON.parse(fs.readFileSync(options.afterPath, "utf8")) as BaselineOutput;
  return formatComparisonReport(compareBaselines(before, after));
}

function isMainModule(): boolean {
  if (process.argv[1] == null) return false;
  return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isMainModule()) {
  try {
    console.log(runCli(process.argv.slice(2)));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
