import { useMemo, useState } from "react";
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
  Cell,
} from "recharts";
import type { MethodologyTickerPayload } from "../../lib/methodology";
import type { ModelResult, NaReasonCategory } from "../../lib/valuation/types";
import { classifyNaReason, NA_REASON_CATEGORY_LABELS } from "../../lib/valuation/model-status";
import { fmtBrl } from "../../lib/methodology";
import investingTargets from "../../../fixtures/investing-fair-values.json";

type Props = { ticker: string; data: MethodologyTickerPayload[] };

const CATEGORY_ORDER = ["cash_flow", "multiple", "earnings", "dividend", "asset", "market"] as const;
const CATEGORY_LABEL: Record<string, string> = {
  cash_flow: "Cash Flow",
  multiple: "Multiples",
  earnings: "Earnings",
  dividend: "Dividend",
  asset: "Asset",
  market: "Market",
};
const CATEGORY_COLOR: Record<string, string> = {
  cash_flow: "#60a5fa",
  multiple: "#a78bfa",
  earnings: "#34d399",
  dividend: "#fbbf24",
  asset: "#f472b6",
  market: "#94a3b8",
};

type Point = {
  x: number;
  y: string;
  modelId: string;
  modelName: string;
  category: string;
  confidence: number;
  inputs: Record<string, number>;
  trimmed: boolean;
  _reason?: string;
  _reasonCategory?: NaReasonCategory;
  _detail?: string;
};

function findInvestingTarget(ticker: string): number | null {
  const row = (investingTargets as { ticker: string; investingFairValue: number }[]).find((r) => r.ticker === ticker);
  return row ? row.investingFairValue : null;
}

export default function ModelDispersionChart({ ticker, data }: Props) {
  const [showTrimmed, setShowTrimmed] = useState(false);
  const [selected, setSelected] = useState<Point | null>(null);

  const entry = data.find((d) => d.ticker === ticker);
  const points = useMemo(() => {
    if (!entry) return [] as Point[];
    const included = new Set(entry.consensus.includedModels);
    return entry.results
      .filter((r): r is Extract<ModelResult, { status: "ok" }> => r.status === "ok")
      .map((r) => ({
        x: r.fairValue,
        y: CATEGORY_LABEL[r.category] ?? r.category,
        modelId: r.modelId,
        modelName: r.modelName,
        category: r.category,
        confidence: r.confidence,
        inputs: r.inputs,
        trimmed: !included.has(r.modelId),
      }));
  }, [entry]);

  if (!entry) return null;

  const excluded = entry.results.filter((r) => r.status === "n/a");
  const price = entry.fundamentals.currentPrice;
  const consensus = entry.consensus.fairValue;
  const fvs = points.map((p) => p.x);
  const minFv = fvs.length ? Math.min(...fvs) : 0;
  const maxFv = fvs.length ? Math.max(...fvs) : price;
  const refTarget = findInvestingTarget(ticker);
  const domainMin = Math.floor(Math.min(0, minFv * 0.9, price * 0.8) / 10) * 10;
  const domainMax = Math.ceil(Math.max(maxFv * 1.1, (refTarget ?? 0) * 1.05, price * 1.1) / 10) * 10;

  const presentCats = new Set(points.map((p) => p.category));
  const yCats = CATEGORY_ORDER.filter((c) => presentCats.has(c) || true).map((c) => CATEGORY_LABEL[c]); // show all; gray empty

  const byCategory = CATEGORY_ORDER.map((cat) => ({
    cat,
    label: CATEGORY_LABEL[cat],
    color: CATEGORY_COLOR[cat],
    points: points.filter((p) => p.category === cat),
  }));

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-gray-400">
          <span className="font-medium text-gray-200">{ticker}</span> · {points.length} applicable points plotted
          <span className="text-gray-600"> · </span>
          <span className="text-amber-400/90">{excluded.length} excluded</span>
        </div>
        <label className="flex items-center gap-2 text-xs text-gray-400">
          <input
            type="checkbox"
            checked={showTrimmed}
            onChange={(e) => setShowTrimmed(e.target.checked)}
            className="rounded border-gray-600 bg-gray-800"
          />
          Show trimmed outliers
        </label>
      </div>

      <div className="h-[340px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ScatterChart margin={{ top: 16, right: 24, bottom: 16, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
            <XAxis
              type="number"
              dataKey="x"
              name="Fair Value"
              domain={[domainMin, domainMax]}
              tick={{ fill: "#9ca3af", fontSize: 11 }}
              tickFormatter={(v: number) => `R$${v}`}
              stroke="#374151"
            />
            <YAxis
              type="category"
              dataKey="y"
              name="Category"
              allowDuplicatedCategory={false}
              domain={yCats}
              tick={{ fill: "#9ca3af", fontSize: 11 }}
              width={78}
              stroke="#374151"
            />
            <Tooltip content={<ChartTooltip />} cursor={{ strokeDasharray: "3 3", stroke: "#374151" }} />
            <ReferenceLine x={price} stroke="#9ca3af" strokeWidth={1.5} label={{ value: `Price R$${price.toFixed(2)}`, fill: "#9ca3af", fontSize: 10, position: "top" }} />
            {consensus !== null && (
              <ReferenceLine x={consensus} stroke="#22d3ee" strokeWidth={1.5} label={{ value: `Consensus R$${consensus.toFixed(2)}`, fill: "#22d3ee", fontSize: 10, position: "insideTopRight" }} />
            )}
            <ReferenceLine x={minFv} stroke="#6b7280" strokeDasharray="4 4" label={{ value: "Min", fill: "#6b7280", fontSize: 10, position: "bottom" }} />
            <ReferenceLine x={maxFv} stroke="#6b7280" strokeDasharray="4 4" label={{ value: "Max", fill: "#6b7280", fontSize: 10, position: "bottom" }} />
            {refTarget != null && (
              <ReferenceLine x={refTarget} stroke="#a78bfa" strokeDasharray="2 3" label={{ value: `Ref R$${refTarget.toFixed(2)}`, fill: "#a78bfa", fontSize: 10, position: "insideBottomRight" }} />
            )}
            {byCategory.map((g) => (
              <Scatter key={g.cat} name={g.label} data={g.points} fill={g.color}>
                {g.points.map((p) => (
                  <Cell
                    key={p.modelId}
                    fill={g.color}
                    fillOpacity={p.trimmed && !showTrimmed ? 0.35 : 0.95}
                    stroke={p.trimmed && showTrimmed ? "#f59e0b" : g.color}
                    strokeWidth={p.trimmed && showTrimmed ? 2 : 0.5}
                    style={{ cursor: "pointer" }}
                    onClick={() => setSelected(p)}
                  />
                ))}
              </Scatter>
            ))}
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-gray-400">
        {byCategory.map((g) => (
          <span key={g.cat} className={`inline-flex items-center gap-1.5 ${g.points.length === 0 ? "opacity-40" : ""}`}>
            <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: g.color }} />
            {g.label}
            <span className="text-gray-600">({g.points.length})</span>
          </span>
        ))}
        <span className="ml-auto text-gray-500">Click a point for model inputs</span>
      </div>

      <ExcludedModelsChips excluded={excluded} onSelect={(r) => setSelected({
        x: 0, y: CATEGORY_LABEL[r.category] ?? r.category, modelId: r.modelId, modelName: r.modelName,
        category: r.category, confidence: 0, inputs: {}, trimmed: false, _reason: r.reason,
        _reasonCategory: r.reasonCategory ?? classifyNaReason(r.reason, r.detail), _detail: r.detail,
      })} />

      {selected && <ModelDetailDrawer point={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function ChartTooltip({ active, payload }: { active?: boolean; payload?: Array<{ payload: Point }> }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded border border-gray-700 bg-gray-950/95 px-3 py-2 text-xs text-gray-200 shadow">
      <div className="font-medium">{p.modelName}</div>
      <div className="text-gray-400 font-mono text-[10px]">{p.modelId} · {p.category}</div>
      <div className="mt-1">FV: <span className="text-emerald-300">{fmtBrl(p.x)}</span></div>
      <div>Confidence: {p.confidence.toFixed(2)}</div>
      {p.trimmed && <div className="mt-1 text-amber-400">Trimmed outlier (15% tail)</div>}
    </div>
  );
}

function ExcludedModelsChips({ excluded, onSelect }: { excluded: Extract<ModelResult, { status: "n/a" }>[]; onSelect: (r: Extract<ModelResult, { status: "n/a" }>) => void }) {
  if (excluded.length === 0) return <p className="mt-3 text-xs text-gray-500">No excluded models for this ticker.</p>;
  return (
    <div className="mt-4">
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Excluded models ({excluded.length})</p>
      <div className="flex flex-wrap gap-2">
        {excluded.map((r) => (
          <button
            key={r.modelId}
            type="button"
            onClick={() => onSelect(r)}
            className="rounded border border-amber-900/50 bg-amber-950/20 px-2 py-1 text-[11px] text-amber-300/90 hover:bg-amber-950/40"
            title={r.detail}
          >
            {r.modelName} <span className="font-mono text-[10px] opacity-80">
              · {NA_REASON_CATEGORY_LABELS[r.reasonCategory ?? classifyNaReason(r.reason, r.detail)]}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function ModelDetailDrawer({ point, onClose }: { point: Point & { _reason?: string; _detail?: string }; onClose: () => void }) {
  const isNa = !!point._reason;
  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <button className="absolute inset-0 bg-black/50" onClick={onClose} aria-label="Close" />
      <div className="relative h-full w-full max-w-md overflow-y-auto border-l border-gray-800 bg-gray-950 p-5 shadow-2xl">
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs uppercase tracking-wider text-gray-500">Model detail</p>
            <h3 className="mt-1 text-lg font-semibold text-gray-100">{point.modelName}</h3>
            <p className="font-mono text-xs text-gray-500">{point.modelId} · {point.category}</p>
          </div>
          <button onClick={onClose} className="rounded border border-gray-700 px-2 py-1 text-xs text-gray-400 hover:text-gray-200">Close</button>
        </div>
        {isNa ? (
          <div className="space-y-2 text-sm">
            <p><span className="text-gray-500">Status:</span> <span className="text-amber-300">N/A</span></p>
            <p>
              <span className="text-gray-500">Category:</span>{" "}
              <span className="text-amber-300/90">
                {point._reasonCategory ? NA_REASON_CATEGORY_LABELS[point._reasonCategory] : ""}
              </span>
            </p>
            <p><span className="text-gray-500">Reason:</span> <span className="font-mono text-amber-300/90">{point._reason}</span></p>
            <p><span className="text-gray-500">Detail:</span> <span className="text-gray-300">{point._detail}</span></p>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded border border-gray-800 bg-gray-900/60 p-2">
                <div className="text-[11px] text-gray-500">Fair value</div>
                <div className="font-medium text-emerald-300">{fmtBrl(point.x)}</div>
              </div>
              <div className="rounded border border-gray-800 bg-gray-900/60 p-2">
                <div className="text-[11px] text-gray-500">Confidence</div>
                <div className="font-medium text-gray-200">{point.confidence.toFixed(2)}</div>
              </div>
            </div>
            {point.trimmed && <p className="text-xs text-amber-400">This point was in a 15% trim tail (excluded from the weighted consensus input set).</p>}
            <div>
              <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Inputs (from fixture)</p>
              <div className="rounded border border-gray-800 bg-gray-900/40">
                {Object.entries(point.inputs).map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-4 border-b border-gray-800/80 px-3 py-1.5 text-xs last:border-b-0">
                    <span className="font-mono text-gray-400">{k}</span>
                    <span className="text-gray-200">{typeof v === "number" ? (Math.abs(v) >= 1000 ? v.toLocaleString("en-US", { maximumFractionDigits: 4 }) : Number(v.toPrecision(6)).toString()) : String(v)}</span>
                  </div>
                ))}
                {Object.keys(point.inputs).length === 0 && <div className="px-3 py-2 text-xs text-gray-500">No inputs recorded.</div>}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
