import { describe, it, expect } from "vitest";
import { dcfModel } from "../dcf";
import { runDcf } from "../dcf-shared";
import { MODELS } from "../../registry";
import { PBR_MOCK } from "../../../mock/fundamentals";

const GROWTH_FCF = [-5.68e9, 2.02e9, 3.21e9, 14.54e9, 14.72e9];
const VOLATILE_FCF = [-1.09e9, 1.58e9, -0.006e9, 1.01e9];

function withFcf(history: number[]) {
  const avg = history.reduce((a, b) => a + b, 0) / history.length;
  return { ...PBR_MOCK, fcfHistory5Y: history, freeCashFlowTTM: avg * 3.2 };
}

describe("DCF FCF peak warning", () => {
  it("fires for sustained FCF growth above 1.5x average", () => {
    const f = withFcf(GROWTH_FCF);
    const dcf = dcfModel(f);
    const shared = runDcf(f, MODELS.dcf_10y_growth, { years: 5, terminalMethod: "growth" });

    expect(dcf.status).toBe("ok");
    expect(shared.status).toBe("ok");
    if (dcf.status === "ok") expect(dcf.assumptions).toContain("fcf_above_5y_average");
    if (shared.status === "ok") expect(shared.assumptions).toContain("fcf_above_5y_average");
  });

  it("still fires for volatile FCF with no sustained growth", () => {
    const f = withFcf(VOLATILE_FCF);
    const dcf = dcfModel(f);
    const shared = runDcf(f, MODELS.dcf_10y_growth, { years: 5, terminalMethod: "growth" });

    expect(dcf.status).toBe("ok");
    expect(shared.status).toBe("ok");
    if (dcf.status === "ok") expect(dcf.assumptions).toContain("fcf_above_5y_average");
    if (shared.status === "ok") expect(shared.assumptions).toContain("fcf_above_5y_average");
  });
});
