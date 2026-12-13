import type { DcfSensitivity } from "../lib/valuation/types";
import { fmtCurrency, fmtPct } from "../lib/format";

export function SensitivityTable({
  sensitivity,
  currency,
}: {
  sensitivity: DcfSensitivity;
  currency: string;
}) {
  const centerValue = sensitivity.grid[1][1];
  const maxDeviation = centerValue == null
    ? 0
    : Math.max(
      ...sensitivity.grid.flat()
        .filter((value): value is number => value != null)
        .map((value) => Math.abs(value - centerValue)),
    );

  return (
    <div className="mt-3 overflow-x-auto">
      <table className="min-w-full border-collapse text-[10px]" aria-label="DCF sensitivity matrix">
        <caption className="mb-1 text-left text-[11px] text-gray-500">
          Sensitivity to discount rate and terminal growth.
        </caption>
        <thead>
          <tr className="text-gray-500">
            <th scope="col" className="px-2 py-1 text-left font-medium">WACC \ Growth</th>
            {sensitivity.growth.map((growth, column) => (
              <th key={column} scope="col" className="px-2 py-1 text-right font-medium">
                {fmtPct(growth, 1)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sensitivity.wacc.map((wacc, row) => (
            <tr key={row} className="border-t border-gray-800">
              <th scope="row" className="px-2 py-1 text-left font-medium text-gray-500">
                {fmtPct(wacc, 1)}
              </th>
              {sensitivity.grid[row].map((fairValue, column) => {
                const isCenter = row === 1 && column === 1;
                const deviation = fairValue == null || centerValue == null
                  ? 0
                  : Math.abs(fairValue - centerValue);
                const opacity = maxDeviation === 0 ? 0.05 : 0.04 + (deviation / maxDeviation) * 0.1;
                const backgroundColor = fairValue == null
                  ? undefined
                  : isCenter
                    ? "rgba(148, 163, 184, 0.06)"
                    : centerValue == null || fairValue === centerValue
                      ? "rgba(148, 163, 184, 0.04)"
                      : fairValue > centerValue
                        ? `rgba(34, 197, 94, ${opacity})`
                        : `rgba(239, 68, 68, ${opacity})`;
                return (
                  <td
                    key={column}
                    className={`px-2 py-1 text-right font-mono ${
                      isCenter ? "font-semibold text-gray-100" : "text-gray-300"
                    }`}
                    style={{
                      backgroundColor,
                      ...(isCenter ? { boxShadow: "inset 0 0 0 1px rgba(156, 163, 175, 0.45)" } : {}),
                    }}
                  >
                    {fairValue == null ? "N/A" : fmtCurrency(fairValue, currency)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
