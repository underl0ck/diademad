import { describe, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const BASE = "https://brapi.dev/api/quote";
const TICKERS = ["ITSA4", "EMBJ3", "GRND3"] as const;

function readDotVarsKey(name: string): string | undefined {
  const p = path.resolve(process.cwd(), ".dev.vars");
  if (!fs.existsSync(p)) return undefined;
  const lines = fs.readFileSync(p, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    if (m[1] === name) {
      const v = m[2].replace(/^['"]|['"]$/g, "").trim();
      return v || undefined;
    }
  }
  return undefined;
}

function getApiKey(): string {
  const key = process.env.BRAPI_API_KEY || readDotVarsKey("BRAPI_API_KEY");
  if (!key) throw new Error("BRAPI_API_KEY missing (set env or .dev.vars).");
  return key;
}

async function getJson(url: string, key: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${key}` },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`brapi ${res.status} ${res.statusText}: ${url} :: ${text.slice(0, 500)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`brapi non-JSON response: ${url} :: ${text.slice(0, 500)}`);
  }
}

describe("brapi diagnostic", () => {
  it("dumps raw quote modules for B3 tickers", async () => {
    const key = getApiKey();

    for (const ticker of TICKERS) {
      const url = `${BASE}/${ticker}?modules=balanceSheetHistory,incomeStatementHistory,cashflowHistory,defaultKeyStatistics,financialData`;
      console.log(`\n=== ${ticker} ===`);
      console.log(`url: ${url}`);
      try {
        const data = await getJson(url, key);
        console.log(JSON.stringify(data, null, 2));
      } catch (e) {
        console.log(`ERROR: ${(e as Error).message}`);
      }
    }
  }, 120_000);
});
