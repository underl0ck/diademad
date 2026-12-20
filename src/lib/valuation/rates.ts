export const US_10Y_TREASURY_YIELD = 0.042;
export const BRAZIL_SELIC_RATE = 0.07;

export function riskFreeRateForCurrency(currency: string): number {
  return currency.trim().toUpperCase() === "BRL"
    ? BRAZIL_SELIC_RATE
    : US_10Y_TREASURY_YIELD;
}
