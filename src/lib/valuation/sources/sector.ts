import { BANKS, FINANCIALS, HOLDING_COMPANIES } from "../sectors";

const STRONG_HOLDING = /ita[úu]sa|participa[çc][õo]es|participacoes/i;
const BANK_OR_INSURANCE = /bank|banc|insurance|insur|segurad/i;
const HOLDING = /holding/i;
const FINANCIAL_SERVICES =
  /financial services|servi[çc]os financeiros|servi[çc]o financeiro/i;
const FINANCIAL = /financial|financeir/i;

export function normalizeSector(sector: string, name = "", industry = ""): string {
  const nameAndIndustry = `${name} ${industry}`;
  const sectorAndIndustry = `${sector} ${industry}`;

  if (STRONG_HOLDING.test(nameAndIndustry)) return HOLDING_COMPANIES;
  if (BANK_OR_INSURANCE.test(sectorAndIndustry) || BANK_OR_INSURANCE.test(name)) return BANKS;
  if (HOLDING.test(nameAndIndustry)) return HOLDING_COMPANIES;
  if (FINANCIAL_SERVICES.test(sectorAndIndustry)) return BANKS;
  if (FINANCIAL.test(sectorAndIndustry)) return FINANCIALS;
  return sector;
}
