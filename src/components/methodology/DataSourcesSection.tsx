import type { MethodologyTickerPayload } from "../../lib/methodology";

export function DataProvenancePanel({ data }: { data: MethodologyTickerPayload[] }) {
  return (
    <div>
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Sources</p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[620px] text-left text-sm">
          <thead>
            <tr className="border-b border-gray-700 text-xs uppercase tracking-wider text-gray-500">
              <th className="py-2 pr-3 font-medium">Source</th>
              <th className="py-2 pr-3 font-medium">Coverage</th>
              <th className="py-2 pr-3 font-medium">What we pull</th>
              <th className="py-2 font-medium">Notes</th>
            </tr>
          </thead>
          <tbody className="text-gray-300">
            <tr className="border-b border-gray-800/80 align-top">
              <td className="py-2 pr-3 font-medium text-gray-100">brapi.dev</td>
              <td className="py-2 pr-3 text-gray-400">B3 (Brazil)</td>
              <td className="py-2 pr-3 text-gray-400">Quote/price, balance sheet, income, cash flow, key statistics, financial data</td>
              <td className="py-2 text-gray-400">Primary source for BRL tickers (e.g., ITSA4.SA, EMBJ3.SA, GRND3.SA).</td>
            </tr>
            <tr className="border-b border-gray-800/80 align-top">
              <td className="py-2 pr-3 font-medium text-gray-100">FMP (Financial Modeling Prep)</td>
              <td className="py-2 pr-3 text-gray-400">US / global</td>
              <td className="py-2 pr-3 text-gray-400">Fundamentals, statements, ratios, growth, price targets (when available on plan)</td>
              <td className="py-2 text-gray-400">Used where coverage/plan allows; US names.</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {data.map((t) => (
          <span key={t.ticker} className="rounded border border-gray-800 bg-gray-900/60 px-2 py-1 text-[11px] text-gray-400">
            <span className="font-mono text-gray-200">{t.ticker}</span>{" "}
            <span className="text-gray-600">·</span> as of <span className="text-gray-300">{t.fundamentals.asOf}</span>{" "}
            <span className="text-gray-600">·</span> <span className="uppercase text-gray-500">{t.fundamentals.source}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function WhatWeDoNotDo() {
  const items = [
    { title: "No black box", body: "Every fair value maps to a named model with published formula and inputs." },
    { title: "No AI-estimated values", body: "AI is never used to invent a price target or a cash-flow number. Valuation math is deterministic." },
    { title: "No magic multiples", body: "Peer multiples are explicit inputs; when missing, the model returns N/A (missing_inputs), not a guess." },
    { title: "No silent fallbacks", body: "Inapplicable models are surfaced as N/A with a reason, never hidden from the result." },
  ];
  return (
    <div className="mt-5 rounded-xl border border-emerald-900/40 bg-emerald-950/10 p-5">
      <div className="mb-3 flex items-center gap-2">
        <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-emerald-900/60 text-emerald-300" aria-hidden="true">
          <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5"><path fillRule="evenodd" d="M16.704 5.29a1 1 0 010 1.42l-7.5 7.5a1 1 0 01-1.42 0l-3.5-3.5a1 1 0 011.42-1.42l2.79 2.79 6.79-6.79a1 1 0 011.42 0z" clipRule="evenodd" /></svg>
        </span>
        <p className="text-xs font-medium uppercase tracking-wider text-emerald-400/90">What we do not do (non-negotiable)</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((it) => (
          <div key={it.title} className="rounded-lg border border-emerald-900/30 bg-gray-950/30 p-3">
            <p className="text-sm font-medium text-gray-100">
              {it.title === "No AI-estimated values" ? <span className="mr-2 rounded bg-emerald-900/50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">Trust anchor</span> : null}
              {it.title}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-gray-400">{it.body}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function KnownLimits() {
  const limits = [
    "Fundamentals are as-reported by the data provider; restatements/lag can affect outputs.",
    "Some fields are proxied/normalized (BRL risk-free uses a normalized rate; beta clamped to [0.8, 2.0]). The UI should flag normalized inputs.",
    "Consensus is a statistical aggregate of models, not a guarantee or investment advice. Dispersion (Section C) communicates uncertainty.",
  ];
  return (
    <div className="mt-5">
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Known limits (honest)</p>
      <ul className="space-y-2 text-sm text-gray-400">
        {limits.map((l) => (
          <li key={l} className="flex gap-2">
            <span className="mt-1.5 h-1 w-1 flex-none rounded-full bg-gray-500" />
            <span>{l}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
