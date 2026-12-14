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

- **Never modify a test without explicit user authorization.** If a test fails,
  report: (a) the assertion, (b) expected value, (c) actual value, (d) root cause.
  Then wait for authorization.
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

## 6. Cache Discipline

- The valuation endpoint caches responses for 3600s under key `vN:valuation:${ticker}`
  (see `worker/index.ts`).
- **Whenever a backend payload changes shape or semantics — new field, fixed bug,
  reverted fix — bump the cache key** (`v12:valuation` → `v13:valuation`).
- **`?cb=$(date +%s)` does NOT bypass the server-side cache.** Only a key bump does.
- Check with: `grep -n "v[0-9]*:valuation" worker/index.ts`
- The current key version is the highest `vN` in that grep. If a change would
  alter any valuation payload, bump N by 1.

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
  - `vN:fundamentals:${ticker}` (or whichever fundamentals cache layer applies)

**Case in point (FCF warning, e757c24):** bumped valuation key
(v16→v17) but not fundamentals. USIM3's v17 valuation cache was written
with stale fundamentals (ratio below threshold at write time), so
cached results lacked the warning. Later reads served fresh fundamentals
(ratio 2.69) alongside stale results (no warning). Fixed by bumping
v17→v18.

## 7. Commit Discipline

- **Verify the diff before writing the commit message.** If the message says
  "bump cache key v13", `git diff worker/index.ts` must actually show
  `v13:valuation`. Never write a commit message describing work not in the diff.
- **For multi-step tasks:** do the edit → `git diff <file>` → confirm → build/test
  → ship → commit. Do NOT bundle edit + commit in one command sequence.
- **One commit per logical change.** Do not bundle unrelated fixes.

## 8. Deploy & Verification

- **After deploy, verify the live payload.** Wrangler exit code is not proof.
  - Run the specific `curl` for the change being deployed.
  - If the payload looks stale, check: (a) is the source edit in the diff?
    (b) is the cache key bumped? (c) is the deploy version current?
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

## 11. Architecture Boundaries

- **Data sources:** `src/lib/valuation/sources/` is the single source of truth
  for external adapters (brapi, Yahoo). Do not duplicate fetch/mapping logic.
- **Core math:** `src/lib/valuation/models/` and `src/lib/valuation/consensus.ts`
  define the valuation logic. Do not alter unless the task explicitly requires
  a financial model change.
- **Data contract:** `Fundamentals` in `src/lib/valuation/types.ts` is the
  immutable contract between data sources and the valuation engine.

## 12. Workflow for New Tasks


1. **Reconnaissance** — read the relevant files, list what you'll change
2. **Plan** — output the plan before editing
3. **Edit** — apply changes
4. **Verify diff** — `git diff <files>` — confirm the change matches the plan
5. **Build & test** — `pnpm build && pnpm test`
6. **Deploy** — `pnpm ship`
7. **Verify live** — curl the affected endpoint, confirm the fix is visible
8. **Commit** — only after live verification
9. **Report** — files changed, test counts, verification output, commit SHA


## State-mutation verification

When a fix involves writing to persistent state (D1, KV, cache, session):
- "Request succeeded" is not proof. The only proof is querying the state directly.
- Silent catches (`.catch(() => {})`) hide bugs for multiple deploy cycles.
  If you need best-effort writes, log the error at `console.error` at minimum.
- Before declaring complete: run a fresh request and `SELECT COUNT(*) FROM <state_table>`
  showing ≥ 1 row. If the table is empty, the fix is not done.