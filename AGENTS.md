# Diademad Project Instructions

## 1. Core Philosophy

Diademad is a financial valuation platform. Rigor, auditability, and data integrity
are non-negotiable. Prefer deterministic, testable code over "magic". This is a
"white box" valuation engine — every number must be traceable to an input and
a methodology.

## 2. Build & Verification Commands

Before any change is considered complete:
- Build: `pnpm build`
- Test: `pnpm test`

If a test fails, STOP. Diagnose the root cause. Never weaken an assertion to make
a test pass.

## 3. Test Discipline

- **Never modify or delete an EXISTING test without explicit user authorization.**
  If a test fails, report: (a) the assertion, (b) expected value, (c) actual value,
  (d) root cause. Then wait for authorization.
- **Adding a NEW test** (new file or a new `it(...)` block) is encouraged and does
  not require prior authorization — but state the addition explicitly in the
  commit message ("added regression test for X"). New tests must not weaken or
  delete existing assertions.
- **Never weaken an assertion to make a test pass.**
- **Follow existing patterns.** Vitest (`describe/it`). Inline fixtures. Shared
  mocks live in `src/lib/mock/fundamentals.ts`. No new test utilities if
  equivalent ones already exist.

## 4. Source Safety

- **Do not modify source files not named in the task.** If a bug requires
  touching another file, report it before editing.
- **Do not install new dependencies.** If a task seems to require one, report
  and stop.
- **Do not refactor unrelated files.** No scope creep.

## 5. Data Honesty

- **No fake data in production.** Missing values become `null`, never `0`,
  never a fabricated number. Examples:
  - OHLC: `{ open: 0, close: 39.79 }` → `{ open: null, close: 39.79 }`
  - Dividend: if EPS ≤ 0, return original dividend (not `0`)
- **No silent failures.** If a critical field is `NaN`/`undefined`, return `null`
  or throw. Never default to `0` — it corrupts valuations.
- **No silent exclusions.** Every model is either `status: "ok"` with a value,
  or `status: "n/a"` with a reason. Never dropped without explanation.
- **No fallback that fabricates external data.** If the real source is
  unavailable, return `null` — never substitute a hardcoded constant, a peer's
  value, or stale cached data. The UI already handles `null` for most fields
  (renders "N/A"). If a hardcoded fallback is genuinely needed, it must be
  labeled as such in the UI ("manual estimate", not "analyst consensus").
  - **Case (G2, commit 310454f):** `{ITSA4:16.51, EMBJ3:131.47, GRND3:6.22}`
    synthetic analyst targets were removed because the UI presented them as
    live analyst data ("Market expectations (analysts)"). GRND3's live response
    was serving 6.22 as if it were real analyst coverage.

## 6. Cache Discipline

- **Two independent cache layers exist in `worker/index.ts`:**
  - Valuation: `vN:valuation:${ticker}` (3600s TTL)
  - Fundamentals: `vM:fundamentals:${ticker}`
- **Whenever a backend payload changes shape or semantics — new field, fixed bug,
  reverted fix — bump the appropriate key(s).**
  - Payload shape change → bump valuation key
  - New decision derived from fundamentals values → bump BOTH (see below)
- **`?cb=$(date +%s)` does NOT bypass the server-side cache.** Only a key bump does.
- **Check current versions with:**
  - `grep -n "valuation:\${ticker}" worker/index.ts`
  - `grep -n "fundamentals:\${ticker}" worker/index.ts`
- Bump N by 1 for the relevant layer. The keys are independent numbers —
  valuation can be v20 while fundamentals is v3.

**When a code change makes a new decision based on fundamentals fields,
bump the fundamentals cache layer too.**

Bumping only `vN:valuation:${ticker}` is insufficient when the new
decision is derived from fundamentals values. The `.fundamentals` and
`.results` fields in a response can come from different snapshots — a
stale `vN:valuation:${ticker}` entry computed against older fundamentals
will not carry the new decision, even if the response's `.fundamentals`
reflects fresh data.

If the new decision depends on fundamentals values, bump both:
  - `vN:valuation:${ticker}` (output shape changed)
  - `vM:fundamentals:${ticker}` (inputs to the decision changed)

**Case in point (FCF warning, e757c24):** bumped valuation key
(v16→v17) but not fundamentals. USIM3's v17 valuation cache was written
with stale fundamentals (ratio below threshold at write time), so
cached results lacked the warning. Later reads served fresh fundamentals
(ratio 2.69) alongside stale results (no warning). Fixed by bumping
v17→v18 (and, in the same session, fundamentals v2→v3 when G2 changed
analystTargetPrice semantics for GRND3).

## 7. Commit Discipline

- **Verify the diff before writing the commit message.** If the message says
  "bump cache key v13", `git diff worker/index.ts` must actually show
  `v13:valuation`. Never write a commit message describing work not in the diff.
- **For multi-step tasks:** do the edit → `git diff <file>` → confirm →
  build/test → **commit** → ship → verify live. Do NOT bundle edit + commit
  in one command sequence.
- **Commit BEFORE you ship.** Git must match what's deployed. If you ship
  before committing, rollback requires wrangler version IDs instead of
  `git revert`, and anyone reading the repo sees code that doesn't match
  what's live. If live verification after ship fails,
  `git revert HEAD && pnpm ship` is a clean rollback.
- **One commit per logical change.** Do not bundle unrelated fixes.
- **"Do NOT ship" means exactly that.** `pnpm build`, `pnpm test`, and
  local dev-server verification are fine. `pnpm ship` and `wrangler deploy`
  require explicit ship authorization in the prompt. If a prompt says
  "do not ship, report and wait", the correct output is a report — not a
  deployment.
- **If you accidentally ship before review:** commit + push immediately
  so git matches what's live, then report the violation. Do not silently
  leave shipped state uncommitted.

## 8. Deploy & Verification

- **After deploy, verify the live payload.** Wrangler exit code is not proof.
  - Run the specific `curl` for the change being deployed.
  - If the payload looks stale, check: (a) is the source edit in the diff?
    (b) is the cache key bumped? (c) is the deploy version current?
- **`X-Cache: HIT` / `MISS` header is your first debugging tool.** If a fix
  appears to not have taken effect, `curl -i` and check the header.
  - `X-Cache: HIT` with old values → cache invalidation missing (bump the key)
  - `X-Cache: MISS` with old values → code change not deployed, or wrong cache
    key was bumped
  - `X-Cache: HIT` with correct values → fine, cached response is correct
- **Never report "Deployment Complete ✅" while verifying stale data.**
  If a fix requires a cache bump to be visible, that bump is part of the fix.

## 9. Parallel Agent Coordination

- **Do NOT run two agents on overlapping files in parallel.**
  - `SymbolPage.tsx`, `consensus.ts`, `worker/index.ts` are the main collision points.
  - If both agents need to edit the same file, run sequentially.
- **If parallelism is required, split by folder ownership:**
  - Agent A: `src/components/**`
  - Agent B: `src/lib/**`
  - Agent C: `worker/**`
  No shared files → zero clobber risk.
- **After a parallel session, always `git diff --stat` and inspect.** Silent
  clobbering is invisible until verified.

## 10. Project-Specific Facts (Do Not Re-Discover)

- **B3 share classes:** ITUB4, PETR4, VALE3 have ON/PN share classes.
  `marketCap / price` reconciliation triggers when they diverge >5%
  (`dataWarnings: ["share_count_reconciled"]`).
- **ADR pairs never as peers:**
  PETR4↔PBR, VALE3↔VALE, ITUB4↔ITUB, EMBJ3↔ERJ, ABEV3↔ABEV, GGBR4↔GGB.
  Self-referential peers are stripped by `stripAdrSelfPeer`.
- **Intrinsic vs Market:** `intrinsicFairValue` excludes the `market` (analyst)
  family. `marketExpectations` is shown separately and never blended in.
- **DCF growth cap:** initial growth is capped at 10%
  (`growthSource: "capped_historical"`). This is by design.
- **Consensus clamp:** intrinsic value is clamped to `[0.2×, 5×]` of price to
  prevent absurd outputs. When it fires, `clampDisclosed: true` and the raw
  value must be shown in both Consumer and Professional modes.
- **Two-stage consensus:** models grouped into 6 families, median per family,
  equal-weighted across non-null families. Not all-models-averaged.
- **D1 tables:** `yahoo_crumb`, `valuation_history`, `users`, `sessions`,
  `watchlist`. All have migrations in `migrations/` (0001-0006). Local dev
  requires `pnpm exec wrangler d1 migrations apply diademad-db --local` on a
  fresh clone — otherwise crumb reads fail with `no such table: yahoo_crumb`
  and history writes silently fail.
- **Rate limits:** `API_LIMITER` 60 req/60s, `HEAVY_LIMITER` 10 req/60s.
  Don't exceed 60 req/min during verification curls — you'll get spurious
  429s.
- **Peer lists must resolve on Yahoo.** Adding `[KLBN11, RFP, UPM]` looks
  reasonable but RFP (Resolute Forest) delisted in 2023 and UPM needs the
  `.HE` suffix for Helsinki. A peer list with unresolvable tickers silently
  produces a distorted single-peer family median (see SUZB3 fix `8984de7` —
  multiple family median was 126 with 1 working peer vs 71 with 3 real peers).
  Verify each peer resolves via `curl .../api/fundamentals/<PEER>` before
  committing a peer-list change.

## 11. Architecture Boundaries

- **Data sources:** `src/lib/valuation/sources/` is the single source of truth
  for external adapters (brapi, Yahoo). Do not duplicate fetch/mapping logic.
- **Core math:** `src/lib/valuation/models/` and `src/lib/valuation/consensus.ts`
  define the valuation logic. Do not alter unless the task explicitly requires
  a financial model change.
- **Data contract:** `Fundamentals` in `src/lib/valuation/types.ts` is the
  immutable contract between data sources and the valuation engine.
- **`worker/lib/*` is importable from `src/lib/valuation/sources/*`**
  (types like `D1Like`, functions like `getYahooCrumb`). Cross-boundary imports
  are intentional for shared D1/Yahoo primitives. Do not break these consumers
  when refactoring `worker/lib/*`. Check importers with:
  `grep -rn "from.*worker/lib" src/`

## 12. Workflow for New Tasks

1. **Reconnaissance** — read the relevant files, list what you'll change
2. **Plan** — output the plan before editing
3. **Edit** — apply changes
4. **Verify diff** — `git diff <files>` — confirm the change matches the plan
5. **Build & test** — `pnpm build && pnpm test`
6. **Commit** — local commit (clear message, test counts, cache bump if any)
7. **Ship** — `pnpm ship` (only with explicit ship authorization)
8. **Verify live** — curl the affected endpoint, confirm the fix is visible
9. **If live verification fails** — `git revert HEAD && pnpm ship`, then report
10. **If live verification succeeds** — `git push`
11. **Report** — files changed, test counts, verification output, commit SHA

## 13. Local Dev Setup

On a fresh clone:

1. `pnpm install`
2. `pnpm exec wrangler d1 migrations apply diademad-db --local` — creates
   `yahoo_crumb`, `valuation_history`, `users`, `sessions`, `watchlist`.
   Without this, Yahoo crumb reads fail with `no such table`.
3. `cp .dev.vars.example .dev.vars` and fill in API keys (brapi, FMP, OAuth).
   Never commit `.dev.vars`.
4. **Start the dev server with `setsid`** — otherwise Ctrl-Z (SIGTSTP) pauses
   it silently. Use:
   `setsid pnpm dev --host 127.0.0.1 > /tmp/vite.log 2>&1 < /dev/null &`
   Then wait a few seconds and read the actual port from the log:
   `grep -oE "Local:.*http://127\.0\.0\.1:[0-9]+" /tmp/vite.log | grep -oE "[0-9]+$"`
   — port 5173 may be taken by another process; vite increments to 5174, 5175,
   etc. Do NOT hardcode 5173.
5. `curl -sf "http://127.0.0.1:$PORT/api/health"` — verify server is alive
   before running verification curls.

## State-mutation verification

When a fix involves writing to persistent state (D1, KV, cache, session):
- "Request succeeded" is not proof. The only proof is querying the state directly.
- Silent catches (`.catch(() => {})`) hide bugs for multiple deploy cycles.
  If you need best-effort writes, log the error at `console.error` at minimum.
- Before declaring complete: run a fresh request and `SELECT COUNT(*) FROM <state_table>`
  showing ≥ 1 row. If the table is empty, the fix is not done.