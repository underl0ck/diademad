import { describe, it, expect } from "vitest";
import { dcfModel } from "../dcf";
import { PBR_MOCK } from "../../../mock/fundamentals";

describe("DCF sensitivity grid invariants", () => {
  it("center cell matches fair value", () => {
    const result = dcfModel(PBR_MOCK);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      expect(result.sensitivity).toBeDefined();
      const sensitivity = result.sensitivity!;
      expect(sensitivity.grid[1][1]).toBeCloseTo(result.fairValue, 10);
    }
  });

  it("lower WACC yields higher value for every growth column", () => {
    const result = dcfModel(PBR_MOCK);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      const grid = result.sensitivity!.grid;
      for (let j = 0; j < 3; j++) {
        const top = grid[0][j];
        const bottom = grid[2][j];
        if (top != null && bottom != null) {
          expect(top).toBeGreaterThan(bottom);
        }
      }
    }
  });

  it("higher terminal growth yields higher value for every WACC row", () => {
    const result = dcfModel(PBR_MOCK);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      const grid = result.sensitivity!.grid;
      for (let i = 0; i < 3; i++) {
        const left = grid[i][0];
        const right = grid[i][2];
        if (left != null && right != null) {
          expect(right).toBeGreaterThan(left);
        }
      }
    }
  });

  it("cells where WACC <= growth are null, not NaN or 0", () => {
    const result = dcfModel(PBR_MOCK);
    expect(result.status).toBe("ok");
    if (result.status === "ok") {
      const { wacc, growth, grid } = result.sensitivity!;
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          if (wacc[i] <= growth[j]) {
            expect(grid[i][j]).toBeNull();
          }
        }
      }
    }
  });
});
