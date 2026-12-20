import { Link } from "react-router-dom";
import KatexBlock from "../components/methodology/KatexBlock";
import { ModeToggle } from "../components/ModeToggle";
import { useAppMode } from "../lib/app-mode";
import {
  DATA_QUALITY_HIGH_RATIO,
  DATA_QUALITY_MEDIUM_RATIO,
  MODEL_AGREEMENT_HIGH_SPREAD,
  MODEL_AGREEMENT_MEDIUM_SPREAD,
} from "../lib/valuation/consensus";

const FAMILIES = [
  { name: "Cash Flow", detail: "Discounted cash-flow models" },
  { name: "Earnings", detail: "Earnings and residual-income models" },
  { name: "Multiple", detail: "Peer-based relative valuation" },
  { name: "Dividend", detail: "Dividend-based valuation" },
  { name: "Asset", detail: "Asset value and sum-of-parts models" },
  { name: "Market", detail: "Analyst consensus, shown separately" },
];

const EXCLUSIONS = [
  {
    model: "DCF for banks",
    rule: "Excluded for financial institutions",
    reason: "Debt and operating cash flow have a different role in financial businesses.",
  },
  {
    model: "Dividend models",
    rule: "Require a qualifying dividend",
    reason: "No dividend, or a yield below the model threshold, is not a stable basis for valuation.",
  },
  {
    model: "Multiples",
    rule: "Require usable peer data",
    reason: "Without comparable peer multiples, a relative valuation is not defensible.",
  },
  {
    model: "Asset models",
    rule: "Require an asset-heavy business",
    reason: "Book and replacement asset values are less informative for other sectors.",
  },
];

export default function MethodologyPage() {
  const { isPro } = useAppMode();
  return (
    <div className="min-h-screen">
      <header className="border-b border-gray-800">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-4">
            <Link to="/" className="text-lg font-semibold tracking-tight transition-colors duration-150 hover:text-gray-300">
              diademad
            </Link>
            <span className="hidden text-gray-700 sm:inline">/</span>
            <span className="hidden text-sm text-gray-400 sm:inline">methodology</span>
          </div>
          <ModeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-10 px-4 py-10 sm:px-6">
        <div>
          <Link to="/" className="inline-block text-xs text-gray-500 transition-colors duration-150 hover:text-gray-300">
            ← Home
          </Link>
          <div className="mt-3 space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-gray-500">Methodology</p>
            <h1 className="text-3xl font-semibold tracking-tight text-gray-100">How fair value is calculated</h1>
          </div>
        </div>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-gray-100">The Core Idea</h2>
          <p className="max-w-3xl text-sm leading-relaxed text-gray-400">
            Diademad calculates intrinsic value using independent valuation families, then equal-weights them to prevent any single methodology from dominating.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-gray-100">Discount Rates and Macro Assumptions</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-400">
            <li>The BRL risk-free rate is the Selic policy rate (13.75% as of 2026-12-09, BCB Copom, manually maintained). The USD rate is a labelled 4.2% 10Y Treasury constant as of 2026-12-09. Unknown or empty currencies fall back to the USD constant with a data warning.</li>
            <li>No additional country-risk premium is stacked on the BRL government rate. The equity risk premium is 5.5%.</li>
            <li>Terminal growth is a nominal 4.5% constant (3.0% inflation target + 1.5% real growth). Models return N/A when terminal growth is not below the discount rate.</li>
            <li>Cost of debt for non-financials is the risk-free rate plus a flat 2.5% spread, then a single 34% statutory tax shield. Observed interest expense over debt is disclosed for comparison, not used to set the rate. Financial institutions use cost of equity as their discount rate and do not apply cost of debt.</li>
            <li>A risk-free rate older than 60 days relative to the valuation date triggers a stale-rate data warning.</li>
          </ul>
        </section>

        {!isPro && (
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-gray-100">What Fair Value Means</h2>
            <p className="max-w-3xl text-sm leading-relaxed text-gray-400">
              Fair value is computed from a company&apos;s cash flows, earnings, and assets using independent valuation models. Analyst expectations are excluded and shown separately for comparison.
            </p>
          </section>
        )}

        {isPro && (
          <>
            <section className="space-y-4">
              <div className="space-y-2">
                <h2 className="text-lg font-semibold text-gray-100">The Two-Stage Consensus</h2>
                <p className="max-w-3xl text-sm leading-relaxed text-gray-400">
                  First, applicable model values are summarized by family using the median. Then the family medians are equally weighted. Market expectations are reported separately and do not enter intrinsic fair value.
                </p>
              </div>
              <div className="overflow-x-auto rounded-lg border border-gray-800 bg-gray-900/40 px-4 py-3 text-gray-200">
                <KatexBlock expression="\mathrm{Intrinsic\ value} = \frac{1}{|\mathcal{F}_{\mathrm{intrinsic}}|}\sum_{f \in \mathcal{F}_{\mathrm{intrinsic}}}\operatorname{median}(V_{f,1}, \ldots, V_{f,n_f})" />
              </div>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {FAMILIES.map(({ name, detail }) => (
                  <li key={name} className="rounded border border-gray-800 px-3 py-2">
                    <div className="text-sm font-medium text-gray-200">{name}</div>
                    <div className="mt-1 text-xs leading-relaxed text-gray-500">{detail}</div>
                  </li>
                ))}
              </ul>
              <p className="text-xs leading-relaxed text-gray-500">
                Cash Flow, Earnings, Multiple, Dividend, and Asset contribute to intrinsic value. Market is shown separately.
              </p>
            </section>

            <section className="space-y-4">
              <h2 className="text-lg font-semibold text-gray-100">Data Quality, Model Agreement, Valuation Uncertainty</h2>
              <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-400">
                <li><strong>Data Quality</strong> — share of intrinsic models (ok and N/A) with usable inputs. High when more than {Math.round(DATA_QUALITY_HIGH_RATIO * 100)}% have inputs, Medium above {Math.round(DATA_QUALITY_MEDIUM_RATIO * 100)}%, Low at {Math.round(DATA_QUALITY_MEDIUM_RATIO * 100)}% or below.</li>
                <li><strong>Model Agreement</strong> — spread between the highest and lowest intrinsic model fair values (max/min across all positive ok intrinsic models, not family medians). High below {MODEL_AGREEMENT_HIGH_SPREAD}×, Medium below {MODEL_AGREEMENT_MEDIUM_SPREAD}×, Low at {MODEL_AGREEMENT_MEDIUM_SPREAD}× or above.</li>
                <li><strong>Valuation Uncertainty</strong> — the inverse of Model Agreement: High when agreement is Low, Low when agreement is High.</li>
              </ul>
              <p className="max-w-3xl text-sm leading-relaxed text-gray-400">
                The headline fair value is withheld when (a) the equal-weighted mean of intrinsic family medians falls outside [0.2×, 5×] of the current price (the clamp changed the value), or (b) fewer than 2 independent intrinsic model families have a value. Withheld tickers show no fair-value number and no fair-value line on the chart.
              </p>
              <p className="max-w-3xl text-sm leading-relaxed text-gray-400">
                The range bar shows the lowest and highest intrinsic family median as track ends, with a tick for each family median. A blue marker marks the intrinsic fair value and a gray marker marks the current market price. Under Low agreement the bar stays neutral gray.
              </p>
            </section>

            <section className="space-y-3">
              <div>
                <h2 className="text-lg font-semibold text-gray-100">What We Exclude and Why</h2>
                <p className="mt-1 text-sm text-gray-400">
                  Excluded models stay visible in the results with a reason.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[36rem] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-gray-700 text-xs uppercase tracking-wide text-gray-500">
                      <th className="px-3 py-2 font-medium">Model</th>
                      <th className="px-3 py-2 font-medium">Exclusion rule</th>
                      <th className="px-3 py-2 font-medium">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {EXCLUSIONS.map(({ model, rule, reason }) => (
                      <tr key={model} className="border-b border-gray-800/70 text-gray-400">
                        <th scope="row" className="px-3 py-3 font-medium text-gray-300">{model}</th>
                        <td className="px-3 py-3">{rule}</td>
                        <td className="px-3 py-3">{reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-gray-100">Data Normalization</h2>
              <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-400">
                <li>Dividends with payout above 100% are capped at the lower of dividend per share and trailing EPS.</li>
                <li>When reported shares and market capitalization differ by more than 5%, shares are reconciled to market capitalization divided by price, with a data warning.</li>
                <li>Initial DCF growth is capped at 10%; the output identifies whether growth is historical, capped, or a fallback.</li>
              </ul>
            </section>

            <section className="space-y-3">
              <h2 className="text-lg font-semibold text-gray-100">Model Inputs and Assumptions</h2>
              <p className="max-w-3xl text-sm leading-relaxed text-gray-400">
                Model inputs and data timestamps are available in the results. DCF assumptions include WACC, cost of equity, initial and terminal growth, and the growth source. The sensitivity grid shows how DCF value changes across nearby discount rates and terminal growth rates. Non-financial WACC blends cost of equity and after-tax cost of debt by market value; financial institutions use cost of equity only. Assumptions also record the risk-free source and as-of date, raw and clamped beta details, the nominal terminal growth basis, and the methodology version.
              </p>
            </section>
          </>
        )}

        <section className="space-y-3 border-t border-gray-800 pt-6">
          <h2 className="text-lg font-semibold text-gray-100">What We Don&apos;t Do</h2>
          <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-gray-400">
            <li>We don&apos;t blend analyst targets into intrinsic value.</li>
            <li>We don&apos;t fabricate missing inputs to force a model result; unsupported models are marked N/A.</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
