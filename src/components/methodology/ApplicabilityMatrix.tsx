import { Fragment, useMemo, useState } from "react";
import type { MethodologyTickerPayload } from "../../lib/methodology";
import type { ModelResult } from "../../lib/valuation/types";
import { classifyNaReason, NA_REASON_CATEGORY_LABELS } from "../../lib/valuation/model-status";
import { fmtBrl } from "../../lib/methodology";

type Filter = "all" | "applicable" | "excluded";

export function ApplicabilityMatrix({ tickers }: { tickers: MethodologyTickerPayload[] }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [open, setOpen] = useState<string | null>(null); // key: modelId:ticker

  const modelRows = useMemo(() => {
    const base = tickers[0]?.results ?? [];
    return base.map((r: ModelResult, idx: number) => ({
      modelId: r.modelId,
      modelName: r.modelName,
      category: r.category,
      cells: tickers.map((t) => (t.results[idx] ?? t.results.find((x) => x.modelId === r.modelId)) as ModelResult | undefined),
    }));
  }, [tickers]);

  const filtered = modelRows.filter((row) => {
    if (filter === "all") return true;
    const anyOk = row.cells.some((c) => c?.status === "ok");
    const anyNa = row.cells.some((c) => c?.status === "n/a");
    return filter === "applicable" ? anyOk : anyNa;
  });

  const counts = useMemo(
    () =>
      tickers.map((t) => ({
        ticker: t.ticker,
        applicable: t.consensus.applicableCount,
        total: t.consensus.totalCount,
        excluded: t.consensus.totalCount - t.consensus.applicableCount,
      })),
    [tickers]
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2 text-xs text-gray-400">
          {counts.map((c) => (
            <span key={c.ticker} className="rounded border border-gray-700 bg-gray-800/60 px-2 py-1">
              <span className="font-medium text-gray-200">{c.ticker}</span>{" "}
              <span className="text-bull">{c.applicable} applicable</span>
              <span className="text-gray-600"> · </span>
              <span className="text-amber-400/90">{c.excluded} excluded</span>
            </span>
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-lg border border-gray-700 bg-gray-800/60 p-1 text-xs">
          {(["all", "applicable", "excluded"] as Filter[]).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded px-2.5 py-1 capitalize transition-colors ${
                filter === f ? "bg-gray-700 text-gray-100" : "text-gray-400 hover:text-gray-200"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-800">
        <table className="w-full min-w-[760px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-gray-700 bg-gray-900/80 text-xs uppercase tracking-wider text-gray-500">
              <th className="sticky left-0 z-10 bg-gray-900/95 px-3 py-2 font-medium">Model</th>
              <th className="px-3 py-2 font-medium">Category</th>
              {tickers.map((t) => (
                <th key={t.ticker} className="px-3 py-2 font-medium">{t.ticker}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((row) => (
              <Fragment key={row.modelId}>
                <tr className="border-b border-gray-800/80 hover:bg-gray-800/30">
                  <td className="sticky left-0 z-10 bg-gray-900/95 px-3 py-2 font-medium text-gray-200">
                    {row.modelName}
                    <div className="font-mono text-[10px] font-normal text-gray-500">{row.modelId}</div>
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-400">{row.category}</td>
                  {row.cells.map((cell: ModelResult | undefined, i: number) => {
                    const ticker = tickers[i].ticker;
                    const key = `${row.modelId}:${ticker}`;
                    const isOpen = open === key;
                    if (!cell) return <td key={key} className="px-3 py-2 text-gray-600">—</td>;
                    return (
                      <td key={key} className="px-3 py-2 align-top">
                        <button
                          type="button"
                          onClick={() => setOpen(isOpen ? null : key)}
                          className={`w-full rounded px-2 py-1 text-left text-xs transition-colors ${
                            cell.status === "ok"
                              ? "bg-emerald-950/40 text-emerald-300 hover:bg-emerald-950/70"
                              : "bg-amber-950/30 text-amber-300/90 hover:bg-amber-950/50"
                          }`}
                          title="Click for details"
                        >
                          {cell.status === "ok" ? (
                            <span>
                              <span className="font-semibold">OK</span> {fmtBrl(cell.fairValue)}
                            </span>
                          ) : (
                            <span>
                              <span className="font-semibold">N/A</span>{" "}
                              <span className="font-mono text-[10px] opacity-90">
                                {NA_REASON_CATEGORY_LABELS[cell.reasonCategory ?? classifyNaReason(cell.reason, cell.detail)]}
                              </span>
                            </span>
                          )}
                        </button>
                        {isOpen && (
                          <div className="mt-1 rounded border border-gray-700 bg-gray-950/80 px-2 py-1.5 text-[11px] text-gray-300">
                            {cell.status === "n/a" ? (
                              <p>
                                <span className="text-gray-500">Reason:</span> {cell.reason.replace(/_/g, " ")}
                                <span className="text-gray-500"> · Detail:</span> {cell.detail}
                              </p>
                            ) : (
                              <div className="space-y-0.5">
                                <p><span className="text-gray-500">FV:</span> {fmtBrl(cell.fairValue)} <span className="text-gray-500">· conf.</span> {cell.confidence.toFixed(2)}</p>
                                <p className="text-gray-500">Inputs: {Object.keys(cell.inputs).slice(0, 4).map((k) => `${k}=${typeof cell.inputs[k] === "number" ? Number(cell.inputs[k]).toPrecision(4) : String(cell.inputs[k])}`).join(", ")}{Object.keys(cell.inputs).length > 4 ? ", …" : ""}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-gray-500">Click any cell for the model detail/inputs. Values use live brapi fundamentals.</p>
    </div>
  );
}
