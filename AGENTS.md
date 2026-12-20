# Diademad Project Instructions

## What this is
- Financial valuation platform (Cloudflare Worker + React/Vite SPA). "White box": every number must be traceable to an input and methodology.
- Package manager: `pnpm`. No CI workflow in repo; local verification is the gate. README is the default Vite template (not authoritative).

## Commands (verified)
- Install: `pnpm install`
- Fresh local DB (required before local dev): `pnpm exec wrangler d1 migrations apply diademad-db --local`
- Apply committed D1 migrations to production before or during an authorized ship: `pnpm exec wrangler d1 migrations apply diademad-db --remote`
- When a change includes a migration, verify it exists in both environments. Locally use `pnpm exec wrangler d1 execute diademad-db --local --command="SELECT name FROM sqlite_master WHERE type='table' AND name='<table>';"`
- After ship, verify the production table with `pnpm exec wrangler d1 execute diademad-db --remote --command="SELECT name FROM sqlite_master WHERE type='table' AND name='<table>';"`
- Dev: `setsid pnpm dev --host 127.0.0.1 > /tmp/vite.log 2>&1 < /dev/null &` then read port: `grep -oE "Local:.*http://127\.0\.0\.1:[0-9]+" /tmp/vite.log | grep -oE "[0-9]+$"` (5173 may shift).
- Build (includes typecheck): `pnpm build` (`tsc -b && vite build`)
- Lint: `pnpm lint`
- Test: `pnpm test` (`vitest run`; includes `src/**/*.test.ts`, `worker/**/*.test.ts`, `scripts/**/*.test.ts`; excludes `scripts/test-yahoo-reliability.test.ts`, `scripts/debug-brapi.test.ts` per `vitest.config.ts`)
- Focused test: `pnpm test -- <path-or-pattern>`
- Ship (deploy): `pnpm ship` (`pnpm build && wrangler deploy`) — only with explicit ship authorization.

Before any change is considered complete: run `pnpm build && pnpm test`. `pnpm lint` separately if needed (build already typechecks). Never weaken assertions to pass.

## Architecture / boundaries (read before editing)
- Frontend: `src/main.tsx` -> `src/App.tsx` -> `src/pages/*` (`SymbolPage.tsx` main view). API client: `src/lib/api.ts`.
- Valuation engine (core math): `src/lib/valuation/models/`, `src/lib/valuation/consensus.ts`, `src/lib/valuation/registry.ts`, `src/lib/valuation/scoring/`, `src/lib/valuation/assumptions.ts`.
- Data contract: `src/lib/valuation/types.ts` (`Fundamentals`) is the immutable contract between sources and engine.
- External data adapters (single source of truth): `src/lib/valuation/sources/` (brapi/yahoo/peers/shares/sector). Do not duplicate fetch/mapping logic.
- Worker/API: `worker/index.ts` (Hono routes, cache keys, rate limits, D1 wiring). Worker helpers: `worker/lib/*`. Auth/security: `worker/middleware/*`, `worker/auth.ts`.
- `worker/lib/*` is intentionally imported by `src/lib/valuation/sources/*` (e.g. `D1Like`, Yahoo crumb helpers). Do not break cross-boundary imports; check with `grep -rn "from.*worker/lib" src/`.
- D1 schema/migrations: `migrations/` (0001-0007). Wrangler config/bindings/rate limits: `wrangler.jsonc`. Env template: `.dev.vars.example` (never commit `.dev.vars`).

## Core discipline
- **No fake data / no silent failures.** Missing values -> `null` (never `0`/fabricated). `NaN`/undefined critical fields -> `null` or throw, never default `0`. Every model is `status:"ok"` with value or `status:"n/a"` with reason (never silently dropped). No fallback that fabricates external data; if unavailable return `null` (UI renders N/A). Hardcoded fallbacks only if explicitly labeled in UI.
- **Source safety.** Do not modify files not named in the task (report first if required). Do not install dependencies. No unrelated refactors.
- **Tests.** Never modify/delete an EXISTING test without explicit user authorization. If a test fails report: assertion, expected, actual, root cause; wait. Adding a NEW test is encouraged (state it in commit message as "added regression test for X"); must not weaken existing assertions. Follow existing Vitest patterns (`describe/it`, inline fixtures; shared mocks in `src/lib/mock/fundamentals.ts`).
- **Commits/ship.** Verify diff before commit message; message must match diff. One logical change per commit. Do the edit -> `git diff <file>` -> build/test -> commit -> (only if authorized) ship -> verify live. "Do NOT ship" means no `pnpm ship`/`wrangler deploy`. Commit BEFORE ship; if shipped accidentally, commit+push immediately and report. If live verification fails after ship: `git revert HEAD && pnpm ship`.

## Cache / deploy gotchas (high-risk)
- Two independent server caches in `worker/index.ts`: valuation `vN:valuation:${ticker}` and fundamentals `vM:fundamentals:${ticker}` (both 3600s via `withCache`). Check current keys:
  - `grep -n "valuation:\${ticker}" worker/index.ts`
  - `grep -n "fundamentals:\${ticker}" worker/index.ts`
- Bump valuation key for payload-shape/semantics changes. If a new decision is derived from fundamentals values, bump BOTH keys (stale valuation cache can be served with fresh fundamentals). `?cb=$(date +%s)` does NOT bypass server cache.
- Historical v17 anomaly (commit `5b9835c`): after v17 shipped with the FCF warning flag, USIM3's cached valuation had been computed against stale fundamentals (ratio below threshold at write time) while the response returned fresh fundamentals; MGLU3 fired correctly. The fix was a v17→v18 bump to force recomputation. Treat a cached valuation as a snapshot of the inputs at write time, not of the response's current `fundamentals`.
- After deploy, verify live payload (wrangler exit code is not proof). `curl -i` and read `X-Cache`: `HIT`+old = cache key not bumped; `MISS`+old = wrong code/key not deployed; `HIT`+correct = ok. Never claim deploy complete while verifying stale data.
- Rate limits (wrangler bindings): `API_LIMITER` 60/60s, `HEAVY_LIMITER` 10/60s (watchlist). Avoid >60 req/min during verification (spurious 429s).

## Dependency overrides (pnpm)
- pnpm v12.18+ ignores `pnpm.overrides` in `package.json` (silently — the `pnpm` field is no longer read). The overrides block must live in `pnpm-workspace.yaml`:
  ```yaml
  overrides:
    cross-spawn: "^7.1.1"
    ws: "^8.23.0"
    katex: "^0.19.1"
    minimatch: "^11.0.8"
  ```
- When adding a dependency override:
  1. Put the block in `pnpm-workspace.yaml` (NOT `package.json`).
  2. Run `pnpm install` to regenerate the lockfile.
  3. Verify with `pnpm why <pkg>` that the override took effect (a single resolved version).
  4. Run `pnpm audit` before and after — expect findings to decrease.
  5. If the override is a major bump relative to the current version, TEST the affected package before committing (e.g. katex 0.16 → 0.19 changed the render API — verify the methodology page still renders).
  6. Defer overrides that would need more than major-bump testing — log them as backlog. (minimatch 10→11 was deferred this way, then adopted as `^11.0.8` after `pnpm audit` and lint/build/test verification.)

## Project-specific facts (do not re-discover)
- B3 share classes (ITUB4/PETR4/VALE3 ON/PN): `marketCap/price` reconciliation triggers when diverged >5% (`dataWarnings: ["share_count_reconciled"]`).
- ADR pairs never peers: PETR4↔PBR, VALE3↔VALE, ITUB4↔ITUB, EMBJ3↔ERJ, ABEV3↔ABEV, GGBR4↔GGB (self-referential peers stripped by `stripAdrSelfPeer`).
- ADR tickers (BABA, TSM, and others) can have `epsTTM` vs. net-income-per-share divergence because Yahoo's `trailingEps` is USD per ADR while `netIncomeTTM`/`sharesOutstanding` may use the issuer's reporting currency and/or ordinary-share count. The `eps_ttm_divergent` warning is correct disclosure and must not be disabled to hide the mismatch. Until the upstream unit mismatch is fixed, `residual_income` and `fcfe` fair values for affected ADRs may not be USD-comparable to the rest of the model table. Backlog: investigate ADR unit normalization to trading currency or exclude affected tickers from currency-inconsistent models.
- `intrinsicFairValue` excludes `market` (analyst) family; `marketExpectations` shown separately, never blended. DCF initial growth capped at 10% (`growthSource:"capped_historical"`).
- **Fair Value / Market Expectations / Market Price separation (never confuse):** `intrinsicFairValue` (src/lib/valuation/consensus.ts) excludes the `market` (analyst) family. `marketExpectations` is shown separately and never blended into intrinsic value. The `analyst_consensus` model row in ModelTable carries an "excluded from intrinsic" tag with tooltip "Analyst consensus is an external benchmark and is excluded from the intrinsic fair value." PriceChart plots price (blue solid) and fair value (green dashed) as distinct series; tooltip labeled "Intrinsic fair value:". ConsensusCard market-expectations box carries copy "Market expectations reflect analyst consensus and may include future growth not yet in historical cash flows. This is excluded from intrinsic valuation." Do NOT blend these three concepts in future changes.
- **DCF implementations are intentionally separate (do not deduplicate as-is):** `src/lib/valuation/models/dcf.ts` (`calculateDcf`, used by the `dcf` model) is a fixed 5-year FCF projection that uses `buildValuationAssumptions` (initial-growth fallback/source metadata), exposes a WACC/terminal-growth sensitivity grid, and returns `inputs` such as `g1`/`g2`/`pvExplicit`/`pvTerminal`/`equityValue`. `src/lib/valuation/models/dcf-shared.ts` (`runDcf`, used by the 5Y/10Y growth/revenue/EBITDA variants) supports configurable 5/10-year horizons and terminal methods (`growth`, `revenue`, `ebitda`), derives `g1 = Math.min(0.10, f.revenueGrowth5Y)` directly without fallback metadata, has no sensitivity grid, and exposes different `inputs` keys (`years`, `terminalValue`, `enterpriseValue`, etc.). Their n/a detail text also differs (`WACC ... <= terminal g` vs `WACC ... <= g`). Unify only with an explicit output/contract migration.
- **Exclusion-reason priority (ADR currency mismatch):** `worker/lib/valuation.ts` applies `currency_mismatch` after sector checks: structural sector exclusions (`invalid_for_financials`, `not_applicable_sector`, `not_asset_heavy`) stay visible, otherwise any non-safe reporting-currency model gets `currency_mismatch` even if it already failed a downstream constraint (e.g. TM DCF/FCFF `growth_exceeds_discount_rate`, BABA EVA `negative_earnings`). Safe trading-currency models (`pe`, `cap_earnings`, `ddm`, `dividend_growth`, `dividend_multistage`) are unchanged. Changing this priority changes the reason payload and requires a valuation cache bump.
- **BRL after-tax cost of debt clamp:** `costOfDebt()` in `src/lib/valuation/math.ts` clamps BRL after-tax Rd (interest expense / debt × (1 − tax)) to `[3%, 15%]`; `ValuationAssumptions` exposes `costOfDebt`, `costOfDebtRaw`, and `costOfDebtClamped`, and `ModelTable` shows a `clamped` badge with the raw rate in its tooltip. This fixes missing-interest `Rd = 0%` cases (PETR4/VALE3/MGLU3) and extreme BRL outliers (ABEV3, banks such as BBAS3 whose EPV/EVA become WACC-sensitive); changing the bounds or removing the clamp requires a valuation cache bump.
- Consensus: 6 families medianed, equal-weighted across non-null families (not all-model average). Intrinsic value clamped to `[0.2×,5×]` of price.
- Peer lists must resolve on Yahoo; verify each peer via `curl .../api/fundamentals/<PEER>` before committing peer-list changes (unresolvable peers distort family median).
- BDR tickers (`isBdrTicker`) use a restricted model set in `worker/lib/valuation.ts` (PE/PB/analyst consensus only); B3 uses full model set.
- D1 tables: `yahoo_crumb`, `yahoo_cooldown`, `valuation_history`, `users`, `sessions`, `watchlist` (migrations 0001-0007). A committed migration is not applied automatically: apply it locally for development and remotely for production. For migration changes, verify the table in local D1 and again in remote D1 after ship; otherwise code using it may fail with `no such table`. State-mutation fixes: "request succeeded" is not proof—query state (`SELECT COUNT(*)...`) after a fresh request; never hide write failures in silent catches (log `console.error` at minimum).

## Parallel work / workflow
- Do NOT run parallel agents on overlapping files; collision hotspots: `src/pages/SymbolPage.tsx`, `src/lib/valuation/consensus.ts`, `worker/index.ts`. If parallel, split by folder ownership (`src/components`, `src/lib`, `worker`) with no shared files; then `git diff --stat` and inspect.
- Default task flow: reconnaissance -> plan -> edit -> `git diff` confirm -> `pnpm build && pnpm test` -> commit -> (only if authorized) ship -> verify live -> report (files, test counts, verification, SHA). For state writes, include direct state proof.

- Do NOT add `Co-authored-by:` trailers. Repo convention is author-only.

- **BRL cost-of-debt clamp (2026-12-18):** Rd clamped to [3%, 15%] after-tax
  for BRL tickers, disclosed via assumptions + a clamped badge. BBAS3's
  fair value shifted 14.25 → 39.96 because bank EPV/EVA is WACC-sensitive.
  Accepted as-is (2026-12-19) — the clamp is honest, the disclosure is
  present, and 133% raw Rd was nonsensical. If bank model methodology is
  revisited later, consider sector-specific Rd handling.

- **SPA fallback shadows arbitrary paths:** the worker serves
  index.html for any unmatched path — /admin, /debug, /metrics all
  return 200 (the SPA shell). Not a leak (no admin routes exist),
  but any future admin/internal route must be registered BEFORE the
  SPA fallback or it will be shadowed. Currently no admin routes exist.
- **Rate limiting status (2026-12):** API_LIMITER / HEAVY_LIMITER
  bindings are configured in wrangler.jsonc + Cloudflare dashboard
  but do NOT enforce on workers.dev (Cloudflare Free tier limitation
  — 65+ requests return 200 not 429). Middleware + config are correct
  and will enforce automatically on Workers Paid plan or via WAF Rate
  Limiting Rules on a custom domain. Defense-in-depth: keep the
  worker-level middleware in place; add WAF rules post-domain-migration.
- **Ops — BRL risk-free rate (macro_rates):** manually maintained.
  Next Copom meeting: 26–27 Jan 2027. Update with
  `scripts/update-macro-rate.mjs` (prints SQL by default; `--local`
  applies to local D1 only; remote via `wrangler d1 execute`).
  The `risk_free_rate_stale` warning fires when `as_of` is more than
  60 days old. Current `as_of` is 2026-12-09, so the warning fires
  from early Feb 2027.
