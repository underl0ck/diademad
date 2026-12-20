import { describe, expect, it, vi } from "vitest";
import type { D1Like, D1LikeStatement } from "./db";
import { loadMacroRates } from "./macro-rates";
import { applyMacroAssumptions, WARNING_MACRO_RATE_FALLBACK_CONSTANT } from "../../src/lib/valuation/rates";
import { PBR_MOCK } from "../../src/lib/mock/fundamentals";

function fakeDb(rows: Array<Record<string, unknown>>): D1Like {
  const stmt: D1LikeStatement = {
    bind: () => stmt,
    first: async () => null,
    all: async <T>() => ({ results: rows as T[] }),
    run: async () => ({}),
  };
  return { prepare: () => stmt };
}

describe("loadMacroRates", () => {
  it("returns an empty map when DB is absent", async () => {
    await expect(loadMacroRates(undefined)).resolves.toEqual({});
  });

  it("loads valid uppercase rows and skips invalid entries", async () => {
    const rates = await loadMacroRates(
      fakeDb([
        { currency: "brl", risk_free_rate: 0.1375, as_of: "2026-12-09", source: "BCB" },
        { currency: "USD", risk_free_rate: null, as_of: "2026-12-09", source: "bad" },
        { currency: "EUR", risk_free_rate: 0.03, as_of: "", source: "bad" },
        { currency: "JPY", risk_free_rate: Number.NaN, as_of: "2026-12-09", source: "bad" },
      ]),
    );
    expect(rates).toEqual({
      BRL: {
        currency: "BRL",
        riskFreeRate: 0.1375,
        asOf: "2026-12-09",
        source: "BCB",
      },
    });
  });

  it("emits the fallback warning when the loaded macro_rates map is empty", async () => {
    const injected = applyMacroAssumptions(
      { ...PBR_MOCK, currency: "BRL", asOf: "2026-12-19T00:00:00.000Z" },
      await loadMacroRates(fakeDb([])),
    );
    expect(injected.riskFreeRate).toBeCloseTo(0.1375, 8);
    expect(injected.dataWarnings).toContain(WARNING_MACRO_RATE_FALLBACK_CONSTANT);
  });

  it("logs and falls back to an empty map when the table is unavailable", async () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const failingDb: D1Like = {
      prepare: () => ({
        bind() { return this; },
        first: async () => null,
        all: async () => { throw new Error("no such table: macro_rates"); },
        run: async () => ({}),
      }),
    };
    await expect(loadMacroRates(failingDb)).resolves.toEqual({});
    expect(errorSpy).toHaveBeenCalled();
    const injected = applyMacroAssumptions(
      { ...PBR_MOCK, currency: "BRL", asOf: "2026-12-19T00:00:00.000Z" },
      await loadMacroRates(failingDb),
    );
    expect(injected.dataWarnings).toContain(WARNING_MACRO_RATE_FALLBACK_CONSTANT);
    errorSpy.mockRestore();
  });
});
