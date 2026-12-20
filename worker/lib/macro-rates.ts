import type { D1Like } from "./db";
import type { MacroRateMap } from "../../src/lib/valuation/rates";

type MacroRateRow = {
  currency: string;
  risk_free_rate: number;
  as_of: string;
  source: string;
};

export async function loadMacroRates(db?: D1Like): Promise<MacroRateMap> {
  if (!db) return {};
  try {
    const result = await db
      .prepare("SELECT currency, risk_free_rate, as_of, source FROM macro_rates")
      .all<MacroRateRow>();
    const rows = result.results ?? [];
    const map: MacroRateMap = {};
    for (const row of rows) {
      const code = String(row.currency ?? "").trim().toUpperCase();
      if (!code) continue;
      if (
        typeof row.risk_free_rate !== "number" ||
        !Number.isFinite(row.risk_free_rate) ||
        typeof row.as_of !== "string" ||
        !row.as_of ||
        typeof row.source !== "string" ||
        !row.source
      ) {
        continue;
      }
      map[code] = {
        currency: code,
        riskFreeRate: row.risk_free_rate,
        asOf: row.as_of,
        source: row.source,
      };
    }
    return map;
  } catch (err) {
    console.error("[macro-rates] read failed:", err);
    return {};
  }
}
