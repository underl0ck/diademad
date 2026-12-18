# Post-Break Review

Running log of issues and drift found when resuming work after a break/context reset.
Scope: 2026-12-18 backlog sweep (UI polish, exclusion reasons, dependency overrides,
DCF comparison, BRL cost-of-debt clamp, health-score correlation review).

## Findings / issues logged

- **Stale component reference (`ModelDispersionChart.tsx`)**: the backlog called for
  replacing a raw `toLocaleString` at `src/components/methodology/ModelDispersionChart.tsx:203`
  with `fmtInput`. That file does not exist in this repo; `src/components/methodology/`
  only contains `KatexBlock.tsx` (the dispersion component is still only in the
  methodology spec as an unimplemented idea). There is no raw `toLocaleString` in
  UI components to migrate; the only UI timestamp is an intentional full date in
  `SymbolPage.tsx`. No edit made.
- **Stale lint baseline**: `pnpm lint` exits 1 with 39 pre-existing errors in
  untouched files. After this sweep it is still exactly 39 errors (0 new in any
  changed file). Keep lint cleanup as a separate task; do not report lint as green.
- **Historical v17 cache anomaly**: `5b9835c` records that after v17 shipped with
  the FCF warning flag, USIM3 served a cached valuation computed against stale
  fundamentals while returning fresh fundamentals (MGLU3 was correct). Fixed then
  by bumping v17→v18. Documented in `AGENTS.md`.
- **ADR currency-mismatch reason priority**: TM DCF/FCFF reported
  `growth_exceeds_discount_rate` (a currency artifact) while FCFE/EPV reported
  `currency_mismatch`; BABA EVA reported `negative_earnings`. Fixed so structural
  sector exclusions remain first and `currency_mismatch` overrides downstream
  failures for non-safe reporting-currency models. Verified TM (DCF/FCFF now
  `currency_mismatch`, intrinsic fair value unchanged 174.69) and BABA (DCF stays
  `invalid_for_financials`, intrinsic fair value still null). Valuation cache
  bumped v30→v31.
- **BRL cost-of-debt data gaps/extremes**: PETR4 and VALE3 have
  `interestExpenseTTM = 0`, which gave `Rd = 0%`. Added disclosed BRL after-tax
  Rd clamp `[3%, 15%]` (`costOfDebt`/`assumptions` fields plus a `clamped` badge).
  Already observed side effects for follow-up review:
  - PETR4: Rd 0%→3.00%, WACC 6.86%→8.06%, intrinsic fair value 99.46→90.32
  - VALE3: Rd 0%→3.00%, WACC 7.98%→8.88%, intrinsic fair value 58.11→49.33
  - WEGE3: Rd 2.74%→3.00%, intrinsic fair value 24.34→24.33
  - ABEV3: Rd 66.13%→15.00%, WACC 12.20%→11.45%, fair value 10.48→10.88
  - MGLU3: Rd 0%→3.00%, WACC 10.25%→11.54%, fair value 44.40→44.30
  - ITUB4 / BBDC4 / ITSA4 / SUZB3: consensus fair value unchanged; ITUB4 and
    BBDC4 EPV values shift within unchanged earnings medians
  - **BBAS3 needs a follow-up look**: Rd 133.66%→15.00%, WACC 91.54%→13.76%,
    EPV becomes positive and consensus fair value jumps 14.25→39.95. This is
    mostly bank EPV/EVA sensitivity to the upper bound rather than a display
    quirk; keep on backlog for bank-model review.
  Valuation cache bumped v31→v32.
- **DCF implementations are not duplicates**: `dcf.ts:calculateDcf` and
  `dcf-shared.ts:runDcf` differ in horizon/terminal methods, initial-growth
  fallback metadata, sensitivity grid, and inputs keys. Documented divergence in
  `AGENTS.md`; no dedup.
- **Dependency audit**: minimatch override `^11.0.8` resolved the 2 moderate
  advisories; `pnpm audit` now reports 0 vulnerabilities, single resolved
  `minimatch@11.0.13`. Build/tests pass; lint still at the 39-error baseline.
- **Health-score correlation review (read-only, N=18)**: pairwise Pearson r shows
  the strongest overlap between growth and profitability (r=0.591) and
  profitability and cash flow (r=0.513); momentum is weakly/negatively related
  to profitability (r=-0.340) and growth (r=-0.239); relative value is nearly
  independent. Composite correlation is highest with profitability (0.714) and
  cash flow (0.644), lowest with momentum (0.251). Equal weights retained; no
  code changes. Caveat: N=18, bounded/clamped [0,100] inputs, and some USD/ADR/B3
  heterogeneity mean these correlations are directional evidence, not final
  factor weights.
- **Verification status at break review**: `pnpm build` passes and
  `pnpm test` passes 201 tests (1 skipped). Production deploy verification is
  still pending; use `X-Cache` and payload inspection after the authorized ship.
