export type DataSource = "fmp" | "yahoo" | "mock" | "brapi";
export type AsOf = string;

export type ModelCategory =
  | "cash_flow" | "earnings" | "dividend"
  | "multiple" | "asset" | "market";

export type ModelId =
  | "dcf" | "fcff" | "fcfe" | "cap_earnings" | "epv" | "residual_income" | "eva"
  | "ddm" | "dividend_growth"
  | "pe" | "ps" | "pb" | "ev_ebitda" | "comps"
  | "sum_of_parts" | "analyst_consensus" | "adjusted_net_assets"
  | "dcf_5y_revenue" | "dcf_5y_ebitda"
  | "dcf_10y_growth" | "dcf_10y_revenue" | "dcf_10y_ebitda"
  | "ev_ebit" | "dividend_multistage";

export type NaReason =
  | "negative_earnings" | "no_dividend" | "no_dividends" | "low_dividend_yield" | "negative_fcf"
  | "growth_exceeds_discount_rate" | "insufficient_history"
  | "missing_inputs" | "not_applicable_sector" | "not_asset_heavy" | "invalid_for_financials"
  | "currency_mismatch";

export type NaReasonCategory =
  | "excluded_by_sector"
  | "missing_data"
  | "missing_peers"
  | "model_constraint";

export type ModelAssumption = "dividend_normalized_for_sustainability" | "eps_forward_rejected" | "fcf_above_5y_average" | "fcf_growth_trend";
export type GrowthSource = "historical" | "capped_historical" | "fallback";

export type WaccBasis = "cost_of_equity_financial" | "blended";
export type BetaClampedTo = "floor" | "cap" | null;
export type TerminalGrowthBasis = "nominal";

export interface ValuationAssumptions {
  riskFreeRate: number;
  riskFreeRateAsOf: string;
  riskFreeRateSource: string;
  equityRiskPremium: number;
  equityRiskPremiumSource: string;
  beta: number;
  betaRaw: number | null;
  betaClampedTo: BetaClampedTo;
  betaDefaulted: boolean;
  costOfEquity: number;
  wacc: number;
  waccBasis: WaccBasis;
  costOfDebtApplicable: boolean;
  costOfDebt: number;
  costOfDebtRaw: number;
  costOfDebtClamped: boolean;
  costOfDebtPreTax: number;
  costOfDebtSpread: number;
  costOfDebtObservedPreTax: number | null;
  terminalGrowth: number;
  terminalGrowthBasis: TerminalGrowthBasis;
  terminalGrowthSource: string;
  terminalGrowthAsOf: string;
  initialGrowth: number;
  growthSource: GrowthSource;
  methodologyVersion: string;
}

export type DcfSensitivity = {
  wacc: [number, number, number];
  growth: [number, number, number];
  grid: [
    [number | null, number | null, number | null],
    [number | null, number | null, number | null],
    [number | null, number | null, number | null],
  ];
};

export type ModelResult =
  | {
      status: "ok";
      modelId: ModelId;
      modelName: string;
      category: ModelCategory;
      fairValue: number;
      confidence: number;
      inputs: Record<string, number>;
      asOf: AsOf;
      assumptions?: ModelAssumption[];
      detail?: string;
      sensitivity?: DcfSensitivity;
    }
  | {
      status: "n/a";
      modelId: ModelId;
      modelName: string;
      category: ModelCategory;
      reason: NaReason;
      detail: string;
      reasonCategory?: NaReasonCategory;
      assumptions?: ModelAssumption[];
    };

export interface PeerMetrics {
  ticker: string;
  sector: string;
  peRatio: number | null;
  evToEbitda: number | null;
  pbRatio: number | null;
  priceToSales: number | null;
  evToRevenue?: number | null;
  evToEbit?: number | null;
}

export interface Fundamentals {
  ticker: string;
  name: string;
  sector: string;
  currency: string;
  reportingCurrency?: string;
  fiscalYearEnd: string;

  currentPrice: number;
  sharesOutstanding: number;
  marketCap: number;

  revenueTTM: number;
  operatingIncomeTTM: number;
  ebitdaTTM: number;
  netIncomeTTM: number;
  epsTTM: number;
  epsForward: number | null;

  totalDebt: number;
  cashAndEquivalents: number;
  totalEquity: number;
  investedCapital: number;
  interestExpenseTTM: number;
  effectiveTaxRate: number;

  freeCashFlowTTM: number;
  operatingCashFlowTTM: number;
  capitalExpendituresTTM: number;
  depreciationAmortizationTTM: number;
  changeInWorkingCapitalTTM: number;
  fcfHistory5Y: number[];

  dividendPerShare: number;
  dividendGrowthRate5Y: number;
  payoutRatio: number;

  revenueGrowth5Y: number;
  revenueGrowthSource?: "historical" | "fallback";
  epsGrowth5Y: number;

  beta: number;
  betaRaw?: number | null;
  betaDefaulted?: boolean;
  riskFreeRate: number;
  riskFreeRateAsOf?: string;
  riskFreeRateSource?: string;
  equityRiskPremium: number;
  longTermGrowthRate: number;
  terminalGrowthBasis?: "nominal";
  terminalGrowthSource?: string;
  terminalGrowthAsOf?: string;

  analystTargetPrice: number | null;
  analystTargetLow: number | null;
  analystTargetHigh: number | null;

  peers: PeerMetrics[];
  peerSource?: "yahoo_fallback" | "live";
  assumptions?: ValuationAssumptions;
  shareCountReconciliation?: {
    original: number;
    adjusted: number;
    percentChange: number;
  };
  epsDivergence?: {
    epsTTM: number;
    impliedEps: number;
    ratio: number;
  };

  source: DataSource;
  asOf: AsOf;
  dataWarnings?: string[];
}

export interface Quote {
  ticker: string;
  price: number;
  change: number;
  changePercent: number;
  volume: number;
  asOf: AsOf;
  source: DataSource;
}

export interface PricePoint {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  volume: number | null;
}

export interface FairValueHistoryPoint {
  date: string;
  intrinsicFairValue: number;
  rawFamilyAverage: number | null;
  methodologyVersion?: string | null;
}

export interface PriceSeries {
  ticker: string;
  points: PricePoint[];
  asOf: AsOf;
  source: DataSource;
  fairValueHistory?: FairValueHistoryPoint[];
}

export interface SubScore {
  value: number;
  inputs: Record<string, number>;
  weight: number;
}

export interface HealthScore {
  composite: number;
  momentum: SubScore;
  growth: SubScore;
  profitability: SubScore;
  cashFlow: SubScore;
  relativeValue: SubScore;
}

export type ConsensusLabel = "High" | "Medium" | "Low";

export type HeadlineStatus = "ok" | "withheld";

export type HeadlineWithheldReason =
  | "consensus_clamped"
  | "insufficient_intrinsic_families";

export interface ConsensusFairValue {
  fairValue: number | null;
  intrinsicFairValue: number | null;
  currencyMismatchSevere: boolean;
  currencyMismatchSafeSubset: boolean;
  marketExpectations: number | null;
  median: number;
  mean: number;
  stdDev: number;
  spread: number;
  certainty: "high" | "medium" | "low";
  dataQuality: ConsensusLabel;
  modelAgreement: ConsensusLabel;
  valuationUncertainty: ConsensusLabel;
  applicableCount: number;
  totalCount: number;
  varianceVsPrice: number;
  includedModels: ModelId[];
  excluded: Array<{ id: ModelId; reason: NaReason; reasonCategory: NaReasonCategory }>;
  familyMedians: Record<ModelCategory, number | null>;
  consensusClamped: boolean;
  rawIntrinsicMean: number | null;
  intrinsicFamilyCount: number;
  intrinsicModelCount: number;
  singleModelHeadline: boolean;
  headlineStatus: HeadlineStatus;
  headlineWithheldReasons: HeadlineWithheldReason[];
}
