import { describe, it, expect, vi, beforeEach } from "vitest";

const { quoteSummaryMock, fundamentalsTimeSeriesMock } = vi.hoisted(() => ({
  quoteSummaryMock: vi.fn(),
  fundamentalsTimeSeriesMock: vi.fn(),
}));

vi.mock("yahoo-finance2", () => ({
  default: class {
    quoteSummary = quoteSummaryMock;
    fundamentalsTimeSeries = fundamentalsTimeSeriesMock;
  },
}));

import { fetchFundamentalsYahoo, YahooRateLimitedError } from "../yahoo";
import type { D1Like, D1LikeStatement } from "../../../../../worker/lib/db";

function makeStatement(): D1LikeStatement {
  const stmt: D1LikeStatement = {
    bind: () => stmt,
    first: async () => null,
    all: async () => ({ results: [] }),
    run: async () => ({}),
  };
  return stmt;
}

function fakeDb(): D1Like {
  return { prepare: () => makeStatement() };
}

describe("Yahoo rate-limit handling", () => {
  beforeEach(() => {
    quoteSummaryMock.mockReset();
    fundamentalsTimeSeriesMock.mockReset();
  });

  it("throws YahooRateLimitedError on 429 without retrying", async () => {
    quoteSummaryMock.mockRejectedValue(new Error("429 Too Many Requests"));
    fundamentalsTimeSeriesMock.mockResolvedValue([]);

    await expect(fetchFundamentalsYahoo(fakeDb(), "NVDA")).rejects.toBeInstanceOf(
      YahooRateLimitedError,
    );
    expect(quoteSummaryMock).toHaveBeenCalledTimes(1);
  });
});
