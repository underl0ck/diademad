import { beforeEach, describe, expect, it, vi } from "vitest";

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

function fakeCooldownDb(): D1Like & { setCooldownUntil: (value: number) => void } {
  let cooldownUntil: number | null = null;

  const db: D1Like & { setCooldownUntil: (value: number) => void } = {
    setCooldownUntil(value: number) {
      cooldownUntil = value;
    },
    prepare(sql: string) {
      const stmt: D1LikeStatement = {
        bind(...values: unknown[]) {
          if (sql.includes("INSERT INTO yahoo_cooldown")) {
            cooldownUntil = values[0] as number;
          }
          return stmt;
        },
        first: async <T = unknown>() => {
          if (sql.includes("FROM yahoo_cooldown")) {
            return (cooldownUntil == null ? null : { cooldown_until: cooldownUntil }) as T | null;
          }
          return null;
        },
        all: async () => ({ results: [] }),
        run: async () => {
          if (sql.includes("DELETE FROM yahoo_cooldown")) {
            cooldownUntil = null;
          }
          return {};
        },
      };
      return stmt;
    },
  };

  return db;
}

describe("Yahoo 429 cooldown", () => {
  beforeEach(() => {
    quoteSummaryMock.mockReset();
    fundamentalsTimeSeriesMock.mockReset();
  });

  it("writes cooldown state and throws after a 429", async () => {
    const db = fakeCooldownDb();
    quoteSummaryMock.mockRejectedValue(new Error("429 Too Many Requests"));
    fundamentalsTimeSeriesMock.mockResolvedValue([]);

    await expect(fetchFundamentalsYahoo(db, "NVDA")).rejects.toBeInstanceOf(YahooRateLimitedError);
  });

  it("throws during cooldown without calling Yahoo", async () => {
    const db = fakeCooldownDb();
    db.setCooldownUntil(Date.now() + 60_000);
    quoteSummaryMock.mockRejectedValue(new Error("429 should not be called"));

    await expect(fetchFundamentalsYahoo(db, "NVDA")).rejects.toBeInstanceOf(YahooRateLimitedError);
    expect(quoteSummaryMock).not.toHaveBeenCalled();
  });

  it("tries Yahoo again after cooldown expiry", async () => {
    const db = fakeCooldownDb();
    db.setCooldownUntil(Date.now() - 1);
    quoteSummaryMock.mockRejectedValue(new Error("429 Too Many Requests"));
    fundamentalsTimeSeriesMock.mockResolvedValue([]);

    await expect(fetchFundamentalsYahoo(db, "NVDA")).rejects.toBeInstanceOf(YahooRateLimitedError);
    expect(quoteSummaryMock).toHaveBeenCalledTimes(1);
  });
});
