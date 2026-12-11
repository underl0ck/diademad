# Scientific Methodology Page — UI Spec

Blueprint for the frontend "Scientific Methodology" page. This page explains (and proves) how the fair-value engine works using live valuations for ITSA4/EMBJ3/GRND3. The frozen golden dataset at `fixtures/methodology-example.json` remains a historical reference and test fixture.

**Design principle:** no magic, no black box, no AI-estimated values. Every number shown is traceable to a named model, explicit inputs, and a deterministic formula.

---

## Section A — The Consensus Math

**Goal:** make the aggregation auditable. Show that the consensus is not a hand-picked number.

### A1. What the user sees
- Headline: "One consensus, 24 auditable models."
- A short explainer (3 bullets max): we run many independent models → we drop inapplicable ones → we aggregate the applicable ones with transparent rules.
- A "How it's computed" card with the formula and the three safeguards (trim, weight, clamp).

### A2. Aggregation steps (render as a vertical stepper)
1. **Run all models** (24). Each returns either `ok` (fair value + confidence + inputs) or `n/a` (explicit reason).
2. **Trim outliers** — sort applicable fair values and drop the bottom 15% and top 15% (middle 70% kept). This prevents a single extreme model from dominating.
3. **Confidence-weighted mean** — compute the consensus from the trimmed set using each model's confidence (and a sector category multiplier, see Section D).
4. **Price clamp** — clamp the result to `[0.2 × currentPrice, 5.0 × currentPrice]` to reject pathological outputs.

### A3. Formula (KaTeX/MathJax)
Render as display math:

$$
\mathrm{Consensus} = \operatorname{clamp}_{[0.2P,\;5P]}\!\left(\frac{\sum_{i \in T} FV_i \cdot c_i \cdot w_{cat(i),\,sector}}{\sum_{i \in T} c_i \cdot w_{cat(i),\,sector}}\right)
$$

Where:
- $FV_i$ = fair value produced by model $i$ (BRL / USD, per share)
- $c_i$ = model confidence (0–1, model-defined base confidence)
- $w_{cat(i),\,sector}$ = category weight multiplier for the model's category given the company's sector (Section D)
- $T$ = applicable models after trimming the top/bottom 15% by $FV_i$ (middle 70%)
- $P$ = current market price
- $\operatorname{clamp}_{[0.2P,5P]}(x)=\min(5P,\max(0.2P,x))$

Also show (secondary, smaller): `Median` and unweighted `Mean` of all applicable (untrimmed) models, for side-by-side comparison (the table in the baseline shows all three).

### A4. Evidence block (from golden dataset)
A live table computed from brapi fundamentals and the 24-model engine:

| Ticker | Current | Consensus (weighted mean) | Mean | Median | Min | Max | Applicable/Total |
|---|---:|---:|---:|---:|---:|---:|---:|
| ITSA4 | R$12.79 | R$10.02 | R$9.53 | R$9.09 | R$2.69 | R$16.51 | 12/24 |
| EMBJ3 | R$112.97 | R$101.66 | R$100.95 | R$106.40 | R$24.56 | R$188.06 | 18/24 |
| GRND3 | R$3.60 | R$6.39 | R$6.92 | R$6.11 | R$2.29 | R$14.87 | 21/24 |

(The values above are a historical fixture snapshot; the live page requests current values from `/api/valuation/:ticker`.)

---

## Section B — The Applicability Matrix

**Goal:** prove the engine refuses to guess. Models are excluded with explicit, data-driven reasons.

### B1. What the user sees
- Headline: "We'd rather say N/A than guess."
- A table: rows = models, columns = the 3 example tickers, cells = `OK (FV)` or `N/A — reason`. Filter toggles: `All / Applicable / Excluded`.
- A reason legend (human-readable).

### B2. Exclusion reasons (user-facing legend)
| Reason code | User-facing label | Meaning |
|---|---|---|
| `invalid_for_financials` | Not valid for financials | DCF/FCFF/FCFE/P-S/EV-style cash-flow enterprise models are not meaningful for banks/holding companies. |
| `not_applicable_sector` | Not applicable to sector | Model's metric is not meaningful for this sector (e.g., EV/EBITDA for financials). |
| `not_asset_heavy` | Not an asset-heavy business | Asset/sum-of-parts models apply to financial/asset-heavy sectors, not this business type. |
| `low_dividend_yield` | Dividend yield too low (<2%) | Dividend discount models require a meaningful yield (>= 2%); growth/non-payer companies excluded. |
| `no_dividends` | No meaningful dividend | Dividend too small or no payout to support a dividend model. |
| `negative_fcf` | Negative free cash flow | Cash-flow valuation needs positive FCF/FCFE. |
| `negative_earnings` | Negative earnings / EVA | Earnings-based model needs positive earnings/economic profit. |
| `growth_exceeds_discount_rate` | Growth >= discount rate | Model math undefined when growth >= required return. |
| `missing_inputs` | Missing required inputs | A required input/peer multiple is unavailable. |
| `insufficient_history` | Insufficient history | Not enough historical data to compute reliably. |

### B3. Example (from golden dataset)
- **ITSA4 (Financials):** DCF/FCFF/FCFE/DCF-variants/P-S/EV-EBITDA/EV-EBIT → `invalid_for_financials` or `not_applicable_sector`; `eva` → `negative_earnings`. Applicable: P/E, P/B, EPV, residual income, DDM/dividend models, SOTP, adjusted net assets, analyst consensus.
- **EMBJ3 (Industrials, yield ~1%):** DDM/dividend_growth/dividend_multistage → `low_dividend_yield`; `fcfe` → `negative_fcf`; SOTP/adjusted net assets → `not_asset_heavy`.
- **GRND3 (Consumer Cyclical):** `eva` → `negative_earnings`; SOTP/adjusted net assets → `not_asset_heavy`.

Each cell links/expands to the model's `detail` string and `inputs` (from the JSON) for auditability.

---

## Section C — The Dispersion Chart

**Goal:** show the full distribution, not just the single consensus number — makes uncertainty visible.

### C1. Chart spec
- **Type:** horizontal scatter/strip plot (one row per category), rendered with the app chart lib (Recharts or equivalent).
- **X-axis:** Fair Value per share (BRL for B3, currency-aware). Linear scale; domain padded to `[min(0, minFV*0.9), maxFV*1.1]`.
- **Y-axis (categorical rows):** `Cash Flow`, `Multiples`, `Earnings`, `Dividend`, `Asset`, `Market` (only show categories that have >=1 applicable model; gray out empty).
- **Points:** one dot per applicable model. Dot label/tooltip: `model name`, `FV`, `confidence`, `key inputs`. Color by category (consistent palette).
- **Reference lines (vertical):**
  - `Current price` (solid neutral) — labeled "Price".
  - `Consensus` (solid accent) — labeled "Consensus (weighted mean)".
  - `Min / Max` applicable (dashed) — labeled.
  - Optional: `Investing.com` reference (dotted, muted) when a reference target exists — labeled "Reference target".
- **Excluded models:** listed below the chart as muted chips with reason (not plotted as values).

### C2. Interactions
- Hover a dot → tooltip with model id, name, fair value, confidence, and the 2-3 most relevant inputs.
- Click a dot → opens a side drawer "Model detail" showing the full `inputs` object and the formula for that model (Section A/B cross-link).
- Toggle: "Show trimmed-out outliers" (highlights the points that fell in the trimmed 15% tails).

### C3. Example callout (EMBJ3, from baseline)
- DCF cluster high (R$131–R$188) vs multiples/earnings lower (R$24–R$112) → wide dispersion (~161%). The consensus (R$101.66) sits between, pulled up by confidence-weighted cash-flow/multiples once low-yield dividend + asset models are excluded. This is exactly what the chart should make obvious.

---

## Section D — Sector-Specific Logic

**Goal:** show the engine adapts method to business type (not one-size-fits-all).

### D1. Category weight multipliers (used in consensus)
| Sector | cash_flow | multiple | earnings | dividend | asset | market |
|---|---:|---:|---:|---:|---:|---:|
| Financials (banks/holdings) | 1.0 (but DCF models N/A) | 1.5x | 1.5x | 1.0x | 2.0x | 1.0x |
| Non-financials (default) | 1.0x | 1.0x | 1.0x | 1.0x | 1.0x | 1.0x |

Rendered as a small matrix with the active row highlighted per ticker. Note: multipliers apply to confidence inside the trimmed weighted mean: $FV_i \cdot c_i \cdot w_{cat,sector}$.

### D2. Sector routing rules (plain language + rule)
- **Financials (banks/holdings):** value on book/earnings/payout. Use `P/B`, `P/E`, `Residual Income (excess returns)`, `EPV`, `Adjusted Net Assets / Sum-of-Parts`, `DDM` (when yield is meaningful). **Exclude** DCF/FCFF/FCFE/DCF-variants, P/S, EV/EBITDA, EV/EBIT (`invalid_for_financials` / `not_applicable_sector`) because leverage/cash-flow semantics differ.
- **Non-financials (growth/industrials/consumer):** value on cash generation and market multiples. Use `DCF` family, `FCFF/FCFE`, `EV/EBITDA`, `EV/EBIT`, `P/E`, comps. **Exclude** asset-heavy models (`not_asset_heavy`).
- **Dividend-light companies (yield < 2%):** exclude `DDM`, `Dividend Growth`, `Dividend Multistage` (`low_dividend_yield`) — DDM is not a valid primary lens when distributions are token.

### D3. Live example cards (from baseline)
- **ITSA4 — Financial holding (sector override to Financials):** DCF family excluded; consensus driven by multiples/earnings/dividend/asset + analyst anchor. Shows `P/B + Residual Income + SOTP` emphasis (asset 2.0x, earnings/multiple 1.5x).
- **EMBJ3 — Industrials, ~1% yield:** DCF family + multiples carry weight; dividend models excluded (`low_dividend_yield`); asset models excluded.
- **GRND3 — Consumer cyclical:** broad model coverage (21/24); DCF + multiples + dividend all contribute.

### D4. Known limitations
- Sector taxonomy is currently coarse: "Financials" includes both holding companies and pure-play banks. SOTP and Adjusted Net Assets are more appropriate for holdings (ITSA4) than pure banks (ITUB4). Refined sub-sector routing is on the roadmap.

---

## Section E — Data Sources

**Goal:** radical transparency about provenance and limits.

### E1. Sources we use
| Source | Coverage | What we pull | Notes |
|---|---|---|---|
| **brapi.dev** | B3 (Brazil) | Quote/price, balance sheet, income, cash flow, key statistics, financial data | Primary source for BRL tickers (e.g., ITSA4.SA, EMBJ3.SA, GRND3.SA). |
| **FMP (Financial Modeling Prep)** | US / global | Fundamentals, statements, ratios, growth, price targets (when available on plan) | Used where coverage/plan allows; US names. |

Each result carries `source` and `asOf` timestamp; the UI shows "Data as of {asOf} · Source: {source}".

### E2. What we do NOT do (non-negotiable, show prominently)
- **No black box.** Every fair value maps to a named model with published formula and inputs.
- **No AI-estimated values.** AI is never used to invent a price target or a cash-flow number. (AI may assist narrative summaries elsewhere, but not valuation math.)
- **No magic multiples.** Peer multiples are explicit inputs; when missing, the model returns `N/A (missing_inputs)`, not a guess.
- **No silent fallbacks.** Inapplicable models are surfaced as N/A with a reason, not hidden.

### E3. Known limits (honest)
- Fundamentals are as-reported by the data provider; restatements/lag can affect outputs.
- Some fields are proxied/normalized (e.g., BRL risk-free uses a normalized rate; beta clamped) — the UI should flag normalized inputs.
- Consensus is a statistical aggregate of models, not a guarantee or investment advice. Dispersion (Section C) communicates uncertainty.
- Sector taxonomy is currently coarse: "Financials" includes both holding companies and pure-play banks. SOTP and Adjusted Net Assets are more appropriate for holdings (ITSA4) than pure banks (ITUB4). Refined sub-sector routing is on the roadmap.

---

## Implementation notes (for frontend)
- **Data:** load `fixtures/methodology-example.json` for the static/demo page; live page swaps in the real `/api/valuation` (or equivalent) payload of the same shape (`fundamentals`, `consensus`, `results[]`).
- **Types:** mirror `src/lib/valuation/types.ts` (`ModelResult`, `ConsensusFairValue`, `Fundamentals`, `NaReason`).
- **Components:** `ConsensusFormulaCard` (A), `ApplicabilityMatrix` (B), `ModelDispersionChart` (C), `SectorLogicMatrix` (D), `DataProvenancePanel` (E).
- **Formatting:** currency-aware (BRL `R$`, USD `$`); percent deltas; show `applicable/total`.
- **Accessibility:** chart needs a data-table fallback (the matrix) and text summary of consensus/min/max.
- **Do not** compute or alter valuation math in the client; render the engine's output.
