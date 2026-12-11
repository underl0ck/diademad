import type { MethodologyPayload } from "../../lib/methodology";
import { fmtBrl } from "../../lib/methodology";

export function ConsensusEvidenceTable({ data }: { data: MethodologyPayload }) {
  return (
    <section className="rounded-lg border border-gray-800 bg-gray-900/50">
      <div className="flex items-baseline justify-between border-b border-gray-800 px-4 py-3">
        <h2 className="text-sm font-medium">Evidence (frozen baseline)</h2>
        <span className="text-xs text-gray-500">3 tickers · 24 models · brapi fundamentals</span>
      </div>
      <div className="overflow-x-auto p-4">
        <table className="w-full min-w-[760px] text-left text-xs">
          <thead className="text-gray-500">
            <tr className="border-b border-gray-800">
              <th className="py-2 pr-3 font-medium">Ticker</th>
              <th className="py-2 pr-3 font-medium text-right">Current</th>
              <th className="py-2 pr-3 font-medium text-right">Consensus (weighted mean)</th>
              <th className="py-2 pr-3 font-medium text-right">Mean</th>
              <th className="py-2 pr-3 font-medium text-right">Median</th>
              <th className="py-2 pr-3 font-medium text-right">Min</th>
              <th className="py-2 pr-3 font-medium text-right">Max</th>
              <th className="py-2 font-medium text-right">Applicable</th>
            </tr>
          </thead>
          <tbody>
            {data.map((row) => {
              const ok = row.results.filter((r) => r.status === "ok");
              const values = ok.map((r) => r.fairValue);
              const min = values.length ? Math.min(...values) : null;
              const max = values.length ? Math.max(...values) : null;
              return (
                <tr key={row.ticker} className="border-b border-gray-800/60 text-gray-200">
                  <td className="py-2 pr-3">
                    <div className="font-medium text-gray-100">{row.ticker}</div>
                    <div className="text-[11px] text-gray-500">{row.fundamentals.name}</div>
                  </td>
                  <td className="py-2 pr-3 text-right font-mono">{fmtBrl(row.fundamentals.currentPrice)}</td>
                  <td className="py-2 pr-3 text-right font-mono text-gray-100">{fmtBrl(row.consensus.fairValue)}</td>
                  <td className="py-2 pr-3 text-right font-mono text-gray-400">{fmtBrl(row.consensus.mean)}</td>
                  <td className="py-2 pr-3 text-right font-mono text-gray-400">{fmtBrl(row.consensus.median)}</td>
                  <td className="py-2 pr-3 text-right font-mono text-gray-400">{min == null ? "N/A" : fmtBrl(min)}</td>
                  <td className="py-2 pr-3 text-right font-mono text-gray-400">{max == null ? "N/A" : fmtBrl(max)}</td>
                  <td className="py-2 text-right font-mono">
                    <span className="text-gray-100">{row.consensus.applicableCount}</span>
                    <span className="text-gray-500">/{row.consensus.totalCount}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <p className="mt-3 text-[11px] text-gray-500">
          Values reflect the frozen baseline (<span className="font-mono">fixtures/methodology-example.json</span>).
          The live page computes from current fundamentals. Consensus = trimmed (15%/15%) confidence-weighted mean, clamped to [0.2x, 5x] price.
        </p>
      </div>
    </section>
  );
}
