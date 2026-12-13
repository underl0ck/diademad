import type { DcfSensitivity } from "../lib/valuation/types";
import { fmtCurrency, fmtPct } from "../lib/format";

export function SensitivityTable({
  sensitivity,
  currency,
}: {
  sensitivity: DcfSensitivity;
  currency: string;
}) {
  return (
    <div className="mt-3 overflow-x-auto">
      <table className="min-w-full border-collapse text-[10px]" aria-label="DCF sensitivity matrix">
        <caption className="mb-1 text-left text-[11px] text-gray-500">
          Sensitivity to discount rate and terminal growth. Center cell is the current DCF fair value.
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
                return (
                  <td
                    key={column}
                    className={`px-2 py-1 text-right font-mono ${
                      isCenter ? "rounded bg-cyan-950/60 font-semibold text-cyan-200" : "text-gray-300"
                    }`}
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
