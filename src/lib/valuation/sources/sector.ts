import { BANKS, FINANCIALS, HOLDING_COMPANIES } from "../sectors";

const STRONG_HOLDING = /ita[úu]sa|participa[çc][õo]es|participacoes/i;
const BANK_OR_INSURANCE = /bank|banc|insurance|insur|segurad/i;
const HOLDING = /holding/i;
const FINANCIAL_SERVICES =
  /financial services|servi[çc]os financeiros|servi[çc]o financeiro/i;
const FINANCIAL = /financial|financeir/i;

export const KNOWN_FINANCIALS = new Set([
  "ITSA4", "ITSA3", "ITUB4", "ITUB3", "BBDC4", "BBDC3", "BBAS3", "SANB11", "BPAC11",
]);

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

export interface ResolveSectorOpts {
  extraBasicMaterials?: string;
  extraEnergy?: string;
  extraFinancials?: string;
}

export function resolveSectorFromIndustry(
  sector: string | null,
  name: string,
  industry: string,
  ticker: string,
  opts: ResolveSectorOpts = {},
): string {
  const { extraBasicMaterials = "", extraEnergy = "", extraFinancials = "" } = opts;

  if (sector == null || sector === "Unknown" || sector === "Unknown Sector") {
    const bmRe = new RegExp(
      `metals|mining|steel${extraBasicMaterials ? "|" + extraBasicMaterials : ""}`,
      "i",
    );
    const enRe = new RegExp(
      `oil|gas${extraEnergy ? "|" + extraEnergy : ""}`,
      "i",
    );
    const fnRe = new RegExp(
      `bank|financial${extraFinancials ? "|" + extraFinancials : ""}`,
      "i",
    );

    if (bmRe.test(industry)) sector = "Basic Materials";
    else if (enRe.test(industry)) sector = "Energy";
    else if (fnRe.test(industry)) sector = "Financials";
    else sector = "Unknown";
  }

  const nameLower = name.toLowerCase();
  if (
    KNOWN_FINANCIALS.has(ticker.toUpperCase()) ||
    (sector === "Unknown" &&
      (nameLower.includes("banco") ||
        nameLower.includes("itaúsa") ||
        nameLower.includes("itausa") ||
        nameLower.includes("holding")))
  ) {
    sector = "Financials";
  }

  return normalizeSector(sector, name, industry);
}
