export const BANKS = "Banks";
export const HOLDING_COMPANIES = "Holding Companies";
export const FINANCIALS = "Financials";

export function isBankSector(sector: string): boolean {
  return sector === BANKS;
}

export function isHoldingCompanySector(sector: string): boolean {
  return sector === HOLDING_COMPANIES;
}

export function isFinancialSector(sector: string): boolean {
  return sector === FINANCIALS || sector === BANKS || sector === HOLDING_COMPANIES;
}

export function isBankOrFinancialSector(sector: string): boolean {
  return sector === BANKS || sector === FINANCIALS;
}

export function isAssetHeavyFinancialSector(sector: string): boolean {
  return sector === FINANCIALS
    || sector === HOLDING_COMPANIES
    || ["Basic Materials", "Materials", "Mining"].includes(sector);
}
