export function normalizeSector(sector: string): string {
  return /financial|bank/i.test(sector) ? "Financials" : sector;
}
