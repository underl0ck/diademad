#!/usr/bin/env node
// Manual macro-rate update helper. No fetch job and no public endpoint.
// Default prints parameterized SQL for review; --local applies it to local D1 only.
import { spawnSync } from "node:child_process";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--local") {
      out.local = true;
      continue;
    }
    if (!arg.startsWith("--")) throw new Error(`Unknown argument: ${arg}`);
    const key = arg.slice(2);
    const value = argv[++i];
    if (value == null) throw new Error(`Missing value for ${arg}`);
    out[key] = value;
  }
  return out;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const currency = (args.currency ?? "").trim().toUpperCase();
  const rate = Number(args.rate);
  const asOf = (args["as-of"] ?? "").trim();
  const source = (args.source ?? "").trim();
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error("Usage: update-macro-rate.mjs --currency BRL --rate 0.1375 --as-of 2026-12-09 --source \"...\" [--local]");
  }
  if (!Number.isFinite(rate) || rate <= 0 || rate >= 1) {
    throw new Error("--rate must be a decimal fraction between 0 and 1");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) {
    throw new Error("--as-of must be YYYY-MM-DD");
  }
  if (!source) throw new Error("--source is required");

  const esc = (value) => value.replace(/'/g, "''");
  const sql = `INSERT INTO macro_rates (currency, risk_free_rate, as_of, source, updated_at) VALUES ('${esc(currency)}', ${rate}, '${esc(asOf)}', '${esc(source)}', CAST(strftime('%s','now') AS INTEGER) * 1000) ON CONFLICT(currency) DO UPDATE SET risk_free_rate = excluded.risk_free_rate, as_of = excluded.as_of, source = excluded.source, updated_at = excluded.updated_at;`;

  if (!args.local) {
    console.log(sql);
    return;
  }
  const result = spawnSync(
    "pnpm",
    ["exec", "wrangler", "d1", "execute", "diademad-db", "--local", `--command=${sql}`],
    { stdio: "inherit" },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}

try {
  main();
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
}
