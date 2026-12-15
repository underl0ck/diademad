export const EPS_TTM_DIVERGENCE_MIN = 0.7;
export const EPS_TTM_DIVERGENCE_MAX = 1.3;

export interface EpsDivergence {
  epsTTM: number;
  impliedEps: number;
  ratio: number;
}

export function epsDivergenceCheck(
  epsTTM: number,
  netIncomeTTM: number,
  sharesOutstanding: number,
): EpsDivergence | null {
  if (
    !Number.isFinite(epsTTM) ||
    epsTTM <= 0 ||
    !Number.isFinite(netIncomeTTM) ||
    netIncomeTTM <= 0 ||
    !Number.isFinite(sharesOutstanding) ||
    sharesOutstanding <= 0
  ) {
    return null;
  }

  const impliedEps = netIncomeTTM / sharesOutstanding;
  if (!Number.isFinite(impliedEps) || impliedEps <= 0) return null;

  const ratio = epsTTM / impliedEps;
  if (
    ratio >= EPS_TTM_DIVERGENCE_MIN &&
    ratio <= EPS_TTM_DIVERGENCE_MAX
  ) {
    return null;
  }

  return { epsTTM, impliedEps, ratio };
}
