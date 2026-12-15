import { describe, it, expect } from "vitest";
import { dcfModel } from "../dcf";
import { fcfGrowthStreak, runDcf } from "../dcf-shared";
import { MODELS } from "../../registry";
import { PBR_MOCK } from "../../../mock/fundamentals";

const NVDA_LIKE = [3.8e9, 27e9, 60.9e9, 96.7e9];
const TROUGH_RECOVERY = [-5.68e9, 2.02e9, 3.21e9, 14.54e9, 14.72e9];
const STEADY = [10e9, 12e9, 14e9, 16e9, 18e9];

function withFcf(history: number[], ttmMultiple = 3.2) {
  const avg = history.reduce((a, b) => a + b, 0) / history.length;
  return { ...PBR_MOCK, fcfHistory5Y: history, freeCashFlowTTM: avg * ttmMultiple };
}

function shared(f: ReturnType<typeof withFcf>) {
  return runDcf(f, MODELS.dcf_10y_growth, { years: 5, terminalMethod: "growth" });
}

describe("fcfGrowthStreak", () => {
  it("counts consecutive increases only when every year is positive", () => {
    expect(fcfGrowthStreak(NVDA_LIKE)).toBe(3);
    expect(fcfGrowthStreak(TROUGH_RECOVERY)).toBe(0);
    expect(fcfGrowthStreak(STEADY)).toBe(4);
    expect(fcfGrowthStreak([])).toBe(0);
  });
});

describe("DCF FCF growth-trend warning", () => {
  it("fires fcf_growth_trend for all-positive multi-year growth above 1.5x average", () => {
    const f = withFcf(NVDA_LIKE);
    const dcf = dcfModel(f);
    const sharedResult = shared(f);

    expect(dcf.status).toBe("ok");
    expect(sharedResult.status).toBe("ok");
    if (dcf.status === "ok") {
      expect(dcf.assumptions).toContain("fcf_growth_trend");
      expect(dcf.assumptions).not.toContain("fcf_above_5y_average");
      expect(dcf.detail).toContain("grown 3 consecutive years");
    }
    if (sharedResult.status === "ok") {
      expect(sharedResult.assumptions).toContain("fcf_growth_trend");
      expect(sharedResult.assumptions).not.toContain("fcf_above_5y_average");
    }
  });

  it("keeps fcf_above_5y_average for a trough-to-recovery series", () => {
    const f = withFcf(TROUGH_RECOVERY);
    const dcf = dcfModel(f);
    const sharedResult = shared(f);

    expect(dcf.status).toBe("ok");
    expect(sharedResult.status).toBe("ok");
    if (dcf.status === "ok") {
      expect(dcf.assumptions).toContain("fcf_above_5y_average");
      expect(dcf.assumptions).not.toContain("fcf_growth_trend");
    }
    if (sharedResult.status === "ok") {
      expect(sharedResult.assumptions).toContain("fcf_above_5y_average");
      expect(sharedResult.assumptions).not.toContain("fcf_growth_trend");
    }
  });

  it("does not fire either warning at a normal ratio", () => {
    const f = withFcf(STEADY, 1.0);
    const dcf = dcfModel(f);
    const sharedResult = shared(f);

    expect(dcf.status).toBe("ok");
    expect(sharedResult.status).toBe("ok");
    const assumptions = dcf.status === "ok" ? dcf.assumptions ?? [] : [];
    expect(assumptions).not.toContain("fcf_growth_trend");
    expect(assumptions).not.toContain("fcf_above_5y_average");
  });
});
