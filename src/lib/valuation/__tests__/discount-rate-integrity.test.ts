import { describe, expect, it } from "vitest";
import { PBR_MOCK } from "../../mock/fundamentals";
import {
  dcf10yGrowthModel,
  dcf5yRevenueModel,
  dcfModel,
  fcfeModel,
  fcffModel,
} from "../models";

describe("discount-rate terminal growth guard", () => {
  it("returns n/a growth_exceeds_discount_rate when terminal growth is not below the discount rate", () => {
    const fundamentals = {
      ...PBR_MOCK,
      riskFreeRate: 0.045,
      beta: 1.35,
      equityRiskPremium: 0.055,
      longTermGrowthRate: 0.5,
    };
    const results = [
      dcfModel(fundamentals),
      fcffModel(fundamentals),
      fcfeModel(fundamentals),
      dcf5yRevenueModel(fundamentals),
      dcf10yGrowthModel(fundamentals),
    ];
    for (const result of results) {
      expect(result.status).toBe("n/a");
      if (result.status === "n/a") {
        expect(result.reason).toBe("growth_exceeds_discount_rate");
      }
    }
  });
});
