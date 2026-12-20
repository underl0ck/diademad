import { describe, it, expect } from "vitest";
import {
  runAllModels, analystConsensusModel, dividendGrowthModel, adjustedNetAssetsModel,
  fcffModel, fcfeModel, capEarningsModel, epvModel, residualIncomeModel, evaModel,
  psModel, pbModel, evEbitdaModel, compsModel, sumOfPartsModel,
} from "../models";
import { ddmModel } from "../models/ddm";
import { dcfModel } from "../models/dcf";
import { evEbitModel } from "../models/ev-ebit";
import { MODELS } from "../registry";
import { ITUB_MOCK, NEG_MOCK, PBR_MOCK } from "../../mock/fundamentals";

describe("runAllModels", () => {
  it("returns exactly one result per registered model", () => {
    const results = runAllModels(ITUB_MOCK);
    expect(results).toHaveLength(Object.keys(MODELS).length);
    expect(results.map((r) => r.modelId).sort()).toEqual(Object.keys(MODELS).sort());
  });

  it("most models yield ok for a healthy dividend payer", () => {
    const ok = runAllModels(ITUB_MOCK).filter((r) => r.status === "ok");
    expect(ok.length).toBeGreaterThanOrEqual(10);
  });

  it("many models yield n/a for a negative-earnings name", () => {
    const na = runAllModels(NEG_MOCK).filter((r) => r.status === "n/a");
    expect(na.length).toBeGreaterThanOrEqual(8);
  });

  it("every result carries valid metadata", () => {
    for (const r of runAllModels(ITUB_MOCK)) {
      expect(r.modelId in MODELS).toBe(true);
      expect(r.modelName).toBe(MODELS[r.modelId].name);
      expect(r.category).toBe(MODELS[r.modelId].category);
    }
  });

  it("every n/a result carries a reason and non-empty detail", () => {
    for (const r of runAllModels(NEG_MOCK)) {
      if (r.status === "n/a") {
        expect(r.reason).toBeTruthy();
        expect(r.detail.length).toBeGreaterThan(0);
        expect(r.reasonCategory).toBeTruthy();
      }
    }
  });

  it("categorizes sector exclusions, missing data, and missing peer multiples", () => {
    const financialDcf = runAllModels(ITUB_MOCK).find((r) => r.modelId === "dcf");
    const negativeEarningsPe = runAllModels(NEG_MOCK).find((r) => r.modelId === "pe");
    const noPeerPe = runAllModels({ ...ITUB_MOCK, peers: [] }).find((r) => r.modelId === "pe");

    expect(financialDcf?.status).toBe("n/a");
    if (financialDcf?.status === "n/a") expect(financialDcf.reasonCategory).toBe("excluded_by_sector");
    expect(negativeEarningsPe?.status).toBe("n/a");
    if (negativeEarningsPe?.status === "n/a") expect(negativeEarningsPe.reasonCategory).toBe("missing_data");
    expect(noPeerPe?.status).toBe("n/a");
    if (noPeerPe?.status === "n/a") expect(noPeerPe.reasonCategory).toBe("missing_peers");
  });

  it("preserves sustainability assumptions in final dividend model results", () => {
    const fundamentals = {
      ...ITUB_MOCK,
      dividendPerShare: 1.6,
      payoutRatio: 2.11,
      epsTTM: 0.8,
    };
    const results = runAllModels(fundamentals);

    for (const modelId of ["ddm", "dividend_growth", "dividend_multistage"] as const) {
      const result = results.find((entry) => entry.modelId === modelId)!;
      expect(result.status).toBe("ok");
      expect(JSON.parse(JSON.stringify(result)).assumptions)
        .toEqual(["dividend_normalized_for_sustainability"]);
    }
  });
});

describe("individual new models", () => {
  it("analyst_consensus returns the analyst target", () => {
    const r = analystConsensusModel(ITUB_MOCK);
    expect(r.status).toBe("ok");
    if (r.status === "ok") expect(r.fairValue).toBeCloseTo(ITUB_MOCK.analystTargetPrice!, 5);
  });

  it("analyst_consensus is n/a when target missing", () => {
    const r = analystConsensusModel({ ...ITUB_MOCK, analystTargetPrice: null });
    expect(r.status).toBe("n/a");
  });

  it("dividend_growth is more conservative than DDM", () => {
    const dg = dividendGrowthModel(ITUB_MOCK);
    const ddm = ddmModel(ITUB_MOCK);
    expect(dg.status).toBe("ok");
    expect(ddm.status).toBe("ok");
    if (dg.status === "ok" && ddm.status === "ok") {
      expect(dg.fairValue).toBeLessThan(ddm.fairValue);
    }
  });

  it("cash-flow and earnings models exclude WACC-based models for ITUB", () => {
    // ITUB is Financials: FCFF/FCFE/EPV/EVA use WACC and are invalid for financials.
    for (const m of [capEarningsModel, residualIncomeModel]) {
      const r = m(ITUB_MOCK);
      expect(r.status).toBe("ok");
      if (r.status === "ok") expect(r.fairValue).toBeGreaterThan(0);
    }
    for (const m of [fcffModel, fcfeModel, epvModel, evaModel]) {
      const r = m(ITUB_MOCK);
      expect(r.status).toBe("n/a");
      if (r.status === "n/a") expect(r.reason).toBe("invalid_for_financials");
    }
  });

  it("excludes EPV and EVA for banks and holding companies", () => {
    for (const sector of ["Banks", "Holding Companies"]) {
      const fixture = { ...ITUB_MOCK, sector };
      const epv = epvModel(fixture);
      const eva = evaModel(fixture);
      expect(epv.status).toBe("n/a");
      if (epv.status === "n/a") expect(epv.reason).toBe("invalid_for_financials");
      expect(eva.status).toBe("n/a");
      if (eva.status === "n/a") expect(eva.reason).toBe("invalid_for_financials");
    }
  });

  it("keeps EPV and EVA behavior unchanged for non-financials", () => {
    const epv = epvModel(PBR_MOCK);
    const eva = evaModel(PBR_MOCK);
    const negEpv = epvModel(NEG_MOCK);
    const negEva = evaModel(NEG_MOCK);

    expect(epv.status).toBe("ok");
    if (epv.status === "ok") expect(epv.fairValue).toBeGreaterThan(0);
    expect(eva.status).toBe("ok");
    if (eva.status === "ok") expect(eva.fairValue).toBeGreaterThan(0);
    expect(negEpv.status).toBe("n/a");
    if (negEpv.status === "n/a") expect(negEpv.reason).toBe("negative_earnings");
    expect(negEva.status).toBe("n/a");
    if (negEva.status === "n/a") expect(negEva.reason).toBe("negative_earnings");
  });

  it("cash-flow and earnings models are n/a for NEG", () => {
    for (const m of [fcffModel, fcfeModel, capEarningsModel, epvModel, residualIncomeModel, evaModel]) {
      const r = m(NEG_MOCK);
      expect(r.status).toBe("n/a");
    }
  });

  it("multiple models compute for ITUB (with Financials gating on EV/EBITDA)", () => {
    expect(psModel(ITUB_MOCK).status).toBe("n/a");             // P/S invalid for financials
    expect(pbModel(ITUB_MOCK).status).toBe("ok");
    expect(compsModel(ITUB_MOCK).status).toBe("ok");
    expect(evEbitdaModel(ITUB_MOCK).status).toBe("n/a");       // financials gate
    // SOTP is allowed for Financials (coarse taxonomy; see TODO in model). Use a lighter-debt
    // variant so the approximation yields positive equity for this assertion.
    const sop = sumOfPartsModel({ ...ITUB_MOCK, totalDebt: 40_000_000_000 });
    expect(sop.status).toBe("ok");
    if (sop.status === "ok") expect(sop.fairValue).toBeGreaterThan(0);
  });

  it("unlocks asset models for holding companies with higher confidence", () => {
    const holding = { ...ITUB_MOCK, sector: "Holding Companies" };
    const sop = sumOfPartsModel({ ...holding, totalDebt: 40_000_000_000 });
    const ana = adjustedNetAssetsModel(holding);

    expect(sop.status).toBe("ok");
    expect(ana.status).toBe("ok");
    if (sop.status === "ok") expect(sop.confidence).toBeGreaterThan(MODELS.sum_of_parts.baseConfidence);
    if (ana.status === "ok") expect(ana.confidence).toBeGreaterThan(MODELS.adjusted_net_assets.baseConfidence);
  });

  it("allows Basic Materials stocks in asset-based models", () => {
    const valeLike = {
      ...ITUB_MOCK,
      sector: "Basic Materials",
      totalDebt: 0,
      ebitdaTTM: 100_000_000_000,
      peers: ITUB_MOCK.peers.map((peer) => ({ ...peer, evToEbitda: 8 })),
    };
    const results = runAllModels(valeLike);
    const sumOfParts = results.find((r) => r.modelId === "sum_of_parts")!;
    const adjustedAssets = results.find((r) => r.modelId === "adjusted_net_assets")!;

    expect(sumOfParts.status).toBe("ok");
    expect(adjustedAssets.status).toBe("ok");
  });

  it("excludes asset and enterprise models for banks", () => {
    const bank = { ...ITUB_MOCK, sector: "Banks" };

    expect(sumOfPartsModel(bank).status).toBe("n/a");
    expect(adjustedNetAssetsModel(bank).status).toBe("n/a");
    expect(dcfModel(bank).status).toBe("n/a");
    expect(fcffModel(bank).status).toBe("n/a");
    expect(fcfeModel(bank).status).toBe("n/a");
    expect(evEbitdaModel(bank).status).toBe("n/a");
    expect(evEbitModel(bank).status).toBe("n/a");
  });

  it("multiple models compute for NEG", () => {
    for (const m of [psModel, pbModel, evEbitdaModel, compsModel]) {
      const r = m(NEG_MOCK);
      expect(r.status).toBe("ok");
      if (r.status === "ok") expect(r.fairValue).toBeGreaterThan(0);
    }
    // Asset models are not applicable to non-asset-heavy sectors.
    expect(sumOfPartsModel(NEG_MOCK).status).toBe("n/a");
  });

  it("adjusted_net_assets uses 10% haircut on book value", () => {
    const r = adjustedNetAssetsModel(ITUB_MOCK);
    expect(r.status).toBe("ok");
    if (r.status === "ok") {
      const bvps = ITUB_MOCK.totalEquity / ITUB_MOCK.sharesOutstanding;
      expect(r.fairValue).toBeCloseTo(bvps * 0.9, 5);
    }
  });
});
