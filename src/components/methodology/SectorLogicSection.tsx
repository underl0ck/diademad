import type { MethodologyTickerPayload } from "../../lib/methodology";
import { fmtBrl } from "../../lib/methodology";
import type { ModelId } from "../../lib/valuation/types";

type SectorKey = "Banks" | "Holding Companies" | "Financials" | "Non-financials";

const WEIGHTS: { sector: string; key: SectorKey; cash_flow: string; multiple: string; earnings: string; dividend: string; asset: string; market: string }[] = [
  { sector: "Banks", key: "Banks", cash_flow: "1.0 (N/A)*", multiple: "1.5x", earnings: "1.5x", dividend: "1.0x", asset: "N/A", market: "1.0x" },
  { sector: "Holding Companies", key: "Holding Companies", cash_flow: "1.0 (N/A)*", multiple: "1.5x", earnings: "1.5x", dividend: "1.0x", asset: "2.0x", market: "1.0x" },
  { sector: "Financials (legacy)", key: "Financials", cash_flow: "1.0 (N/A)*", multiple: "1.5x", earnings: "1.5x", dividend: "1.0x", asset: "2.0x", market: "1.0x" },
  { sector: "Non-financials (default)", key: "Non-financials", cash_flow: "1.0x", multiple: "1.0x", earnings: "1.0x", dividend: "1.0x", asset: "1.0x", market: "1.0x" },
];

function sectorKeyFor(t: MethodologyTickerPayload): SectorKey {
  const sector = t.fundamentals.sector;
  if (sector === "Banks" || sector === "Holding Companies" || sector === "Financials") return sector;
  return "Non-financials";
}
function sectorLabelFor(t: MethodologyTickerPayload): string {
  if (t.ticker === "ITSA4") return "Holding company (Holding Companies)";
  if (t.ticker === "EMBJ3") return "Industrials (non-financial)";
  if (t.ticker === "GRND3") return "Consumer cyclical (non-financial)";
  return t.fundamentals.sector;
}

export function SectorWeightMatrix({ data, selected }: { data: MethodologyTickerPayload[]; selected: string }) {
  const sel = data.find((d) => d.ticker === selected);
  const active = sel ? sectorKeyFor(sel) : "Holding Companies";
  return (
    <div className="overflow-x-auto">
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Category weight multipliers (confidence-weighted mean)</p>
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-gray-700 text-xs uppercase tracking-wider text-gray-500">
            <th className="py-2 pr-3 font-medium">Sector</th>
            <th className="py-2 px-2 font-medium">cash_flow</th>
            <th className="py-2 px-2 font-medium">multiple</th>
            <th className="py-2 px-2 font-medium">earnings</th>
            <th className="py-2 px-2 font-medium">dividend</th>
            <th className="py-2 px-2 font-medium">asset</th>
            <th className="py-2 px-2 font-medium">market</th>
          </tr>
        </thead>
        <tbody>
          {WEIGHTS.map((row) => {
            const isActive = row.key === active;
            return (
              <tr key={row.key} className={`border-b border-gray-800/80 ${isActive ? "bg-cyan-950/20" : ""}`}>
                <td className={`py-2 pr-3 font-medium ${isActive ? "text-cyan-200" : "text-gray-300"}`}>
                  {row.sector}
                  {isActive && <span className="ml-2 rounded bg-cyan-900/50 px-1.5 py-0.5 text-[10px] font-normal text-cyan-300">selected: {selected}</span>}
                </td>
                <td className="py-2 px-2 text-gray-300">{row.cash_flow}</td>
                <td className="py-2 px-2 text-gray-300">{row.multiple}</td>
                <td className="py-2 px-2 text-gray-300">{row.earnings}</td>
                <td className="py-2 px-2 text-gray-300">{row.dividend}</td>
                <td className="py-2 px-2 text-gray-300">{row.asset}</td>
                <td className="py-2 px-2 text-gray-300">{row.market}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-gray-500">
        *Cash-flow DCF/FCFF/FCFE and EV-family models are excluded for Banks, Holding Companies, and legacy Financials by rule;
        the 1.0x weight applies only to sectors where they run.
        Multipliers apply inside the trimmed weighted mean: <span className="font-mono">FVᵢ · cᵢ · w(category, sector)</span>.
      </p>
    </div>
  );
}

export function SectorRoutingRules() {
  const rules = [
    {
      title: "Banks",
      body: "Value on book, earnings, and payout. Use P/B, P/E, Residual Income, EPV, DDM. Exclude DCF/FCFF/FCFE/DCF-variants, P/S, EV/EBITDA, EV/EBIT, SOTP, and Adjusted Net Assets.",
      example: "ITUB4 → enterprise and asset models excluded.",
      tone: "border-cyan-900/50 bg-cyan-950/10",
    },
    {
      title: "Holding Companies",
      body: "Value on NAV and look-through holdings. Use SOTP, Adjusted Net Assets, P/B, P/E, Residual Income, EPV, DDM. Exclude DCF/FCFF/FCFE/DCF-variants, P/S, EV/EBITDA, and EV/EBIT.",
      example: "ITSA4 → asset models unlocked and up-weighted.",
      tone: "border-sky-900/50 bg-sky-950/10",
    },
    {
      title: "Non-financials (growth/industrials/consumer)",
      body: "Value on cash generation and market multiples. Use DCF family, FCFF/FCFE, EV/EBITDA, EV/EBIT, P/E, comps. Exclude asset-heavy models (SOTP/Adjusted Net Assets).",
      example: "GRND3 → 21/24 applicable (broad coverage).",
      tone: "border-emerald-900/50 bg-emerald-950/10",
    },
    {
      title: "Dividend-light (yield < 2%)",
      body: "Exclude DDM, Dividend Growth, Dividend Multistage. DDM is not a valid primary lens when distributions are token.",
      example: "EMBJ3 → loses 3 dividend models (low_dividend_yield).",
      tone: "border-amber-900/50 bg-amber-950/10",
    },
  ];
  return (
    <div className="mt-5">
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Routing rules (plain language)</p>
      <div className="grid gap-3 md:grid-cols-2">
        {rules.map((r) => (
          <div key={r.title} className={`rounded-lg border p-3 ${r.tone}`}>
            <h4 className="text-sm font-medium text-gray-100">{r.title}</h4>
            <p className="mt-1 text-xs leading-relaxed text-gray-400">{r.body}</p>
            <p className="mt-2 text-[11px] text-gray-300"><span className="text-gray-500">Example:</span> {r.example}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function topDrivers(t: MethodologyTickerPayload): { name: string; fv: number }[] {
  const ok = t.results.filter((r) => r.status === "ok");
  // Prefer a representative mix: pick notable ones per ticker for the "why" narrative
  const byId = new Map(ok.map((r) => [r.modelId, r]));
  const pick = (ids: ModelId[]) => ids.map((id) => byId.get(id)).filter((r): r is (typeof ok)[number] => !!r).map((r) => ({ name: r.modelName, fv: r.fairValue }));
  if (t.ticker === "ITSA4") return pick(["sum_of_parts", "adjusted_net_assets", "pe"]);
  if (t.ticker === "EMBJ3") return pick(["dcf", "ev_ebitda", "analyst_consensus"]);
  return pick(["dcf", "pe", "analyst_consensus"]);
}

function whyLine(t: MethodologyTickerPayload): string {
  if (t.ticker === "ITSA4") return "Holding company: DCF and EV-family models excluded; consensus anchored by NAV/SOTP and adjusted net assets, with earnings and multiples supplementing.";
  if (t.ticker === "EMBJ3") return "Cash-flow and multiples carry weight; dividend models excluded (<2% yield) and asset models excluded (non-asset-heavy). Wide dispersion signals uncertainty.";
  return "Broad coverage (most models applicable). DCF, multiples, and dividend lenses all contribute; EVA excluded (negative EVA).";
}

export function SectorExampleCards({ data }: { data: MethodologyTickerPayload[] }) {
  return (
    <div className="mt-5">
      <p className="mb-2 text-xs font-medium uppercase tracking-wider text-gray-500">Live examples</p>
      <div className="grid gap-3 md:grid-cols-3">
        {data.map((t) => {
          const drivers = topDrivers(t);
          return (
            <div key={t.ticker} className="rounded-lg border border-gray-800 bg-gray-900/60 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h4 className="font-mono text-sm font-semibold text-gray-100">{t.ticker}</h4>
                <span className="text-[11px] text-gray-500">{t.consensus.applicableCount}/{t.consensus.totalCount} applicable</span>
              </div>
              <p className="mt-0.5 text-xs text-gray-400">{sectorLabelFor(t)}</p>
              <div className="mt-3 space-y-1">
                {drivers.map((d) => (
                  <div key={d.name} className="flex items-center justify-between text-xs">
                    <span className="text-gray-400">{d.name}</span>
                    <span className="font-mono text-gray-200">{fmtBrl(d.fv)}</span>
                  </div>
                ))}
              </div>
              <p className="mt-3 text-[11px] leading-relaxed text-gray-500">{whyLine(t)}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function KnownLimitationsCard() {
  return (
    <div className="mt-5 rounded-lg border border-amber-900/40 bg-amber-950/10 p-4">
      <p className="text-xs font-medium uppercase tracking-wider text-amber-400/80">Sector routing</p>
      <p className="mt-2 text-sm leading-relaxed text-amber-100/80">
        Banks and holding companies are now routed separately. SOTP and Adjusted Net Assets apply to holding companies
        (e.g., ITSA4) and are excluded for pure-play banks (e.g., ITUB4). Generic health scores are hidden for both;
        holdings are valued on NAV and SOTP.
      </p>
    </div>
  );
}
