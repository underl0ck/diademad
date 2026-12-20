import { useEffect, useRef, useState } from "react";
import {
  createChart, ColorType, LineSeries, LineStyle,
  type IChartApi, type Time,
} from "lightweight-charts";
import type { FairValueHistoryPoint, PriceSeries } from "../lib/valuation/types";
import { fmtCurrency } from "../lib/format";

interface Props {
  series: PriceSeries;
  fairValue: number | null;
  fairValueHistory?: FairValueHistoryPoint[];
  currency: string;
  modelAgreement?: "High" | "Medium" | "Low";
}

const UP = "#60a5fa";
const FAIR = "#00A65A";
const FAIR_NEUTRAL = "#9ca3af";

export function PriceChart({ series, fairValue, fairValueHistory = [], currency, modelAgreement }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const [tip, setTip] = useState<{ left: number; y: number; date: string; value: number; raw?: number | null } | null>(null);

  useEffect(() => {
    const points = series.points.filter((point) => Number.isFinite(point.close) && point.close > 0);
    if (!ref.current || points.length === 0) return;

    const code = currency.trim().toUpperCase();
    const priceFormatter = new Intl.NumberFormat(code === "BRL" ? "pt-BR" : "en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const chart = createChart(ref.current, {
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: "#9ca3af",
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { visible: false },
      },
      localization: {
        priceFormatter: (value: number) => priceFormatter.format(value),
      },
      rightPriceScale: { borderColor: "#374151" },
      timeScale: {
        borderColor: "#374151",
        // Consistent 4-digit year labels; avoids clipped first label.
        tickMarkFormatter: (time: string) => {
          const date = new Date(String(time));
          if (Number.isNaN(date.getTime())) return String(time);
          return date.getFullYear().toString();
        },
      },
      autoSize: true,
    });
    chartRef.current = chart;

    const price = chart.addSeries(LineSeries, {
      color: UP, lineWidth: 2, priceLineVisible: false, lastValueVisible: true,
    });
    price.setData(
      points.map((p) => ({ time: p.date as Time, value: p.close })),
    );

    const fair = chart.addSeries(LineSeries, {
      color: modelAgreement === "Low" ? FAIR_NEUTRAL : FAIR,
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      priceLineVisible: false,
      lastValueVisible: fairValue != null,
    });

    const byDate = new Map(fairValueHistory.map((p) => [p.date, p]));
    const validHistory = fairValueHistory.filter(
      (p) => Number.isFinite(p.intrinsicFairValue) && p.intrinsicFairValue > 0,
    );
    if (fairValue === null) {
      fair.setData([]);
    } else if (validHistory.length >= 2) {
      fair.setData(validHistory.map((p) => ({ time: p.date as Time, value: p.intrinsicFairValue })));
    } else {
      const first = points[0].date as Time;
      const last = points[points.length - 1].date as Time;
      fair.setData([
        { time: first, value: fairValue },
        { time: last, value: fairValue },
      ]);
    }

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.point) {
        setTip(null);
        return;
      }
      const d = param.seriesData.get(fair) as { value?: number } | undefined;
      if (!d || typeof d.value !== "number") {
        setTip(null);
        return;
      }
      const date = String(param.time);
      const raw = byDate.get(date)?.rawFamilyAverage;
      const maxLeft = Math.max(0, (ref.current?.clientWidth ?? 0) - 190);
      const left = Math.max(0, Math.min(param.point.x + 8, maxLeft));
      setTip({ left, y: param.point.y, date, value: d.value, raw });
    });

    chart.timeScale().fitContent();

    return () => { chart.remove(); chartRef.current = null; };
  }, [series, fairValue, fairValueHistory, currency]);

  const history = fairValueHistory.length >= 7 ? fairValueHistory : null;
  const locale = currency.trim().toUpperCase() === "BRL" ? "pt-BR" : "en-US";
  const sinceDate = history
    ? formatHistoryDate(history[0].date, locale)
    : null;
  const years = history
    ? Math.max(1, Math.round((new Date(history[history.length - 1].date).getTime() - new Date(history[0].date).getTime()) / (365.25 * 24 * 60 * 60 * 1000)))
    : null;

  // Methodology break: first point whose methodologyVersion differs from the
  // legacy (null) points. Only shown when history mixes versions.
  const firstCurrentVersionIndex = history
    ? history.findIndex((p) => p.methodologyVersion != null)
    : -1;
  const hasLegacy = history ? history.some((p) => p.methodologyVersion == null) : false;
  const showBreakMarker = firstCurrentVersionIndex > 0 && hasLegacy;

  return (
    <div>
      <div className="relative h-72 w-full">
        <div ref={ref} className="h-72 w-full" />
        {tip && (
          <div
            className="pointer-events-none absolute z-10 rounded border border-gray-700 bg-gray-900/95 px-2 py-1 text-[10px] text-gray-200"
            style={{
              left: tip.left,
              top: Math.max(tip.y - 40, 0),
            }}
          >
            <div className="text-gray-400">{tip.date}</div>
            <div>Intrinsic fair value: {fmtCurrency(tip.value, currency)}</div>
            {tip.raw != null && Math.abs(tip.raw - tip.value) > 0.01 && (
              <div className="text-amber-300">Raw: {fmtCurrency(tip.raw, currency)} (capped)</div>
            )}
          </div>
        )}
      </div>
      {history && (
        <>
          <p className="mt-2 text-xs text-gray-500">
            Fair value history: {history.length} weekly points over {years} year{years !== 1 ? "s" : ""} since {sinceDate}
          </p>
          {showBreakMarker && (
            <p className="mt-1 text-xs text-gray-500">
              Fair value method updated Dec 2026; earlier points are not comparable.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function formatHistoryDate(date: string, locale: string): string {
  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString(
    locale,
    locale === "pt-BR"
      ? { day: "2-digit", month: "2-digit" }
      : { month: "short", day: "numeric" },
  );
}
