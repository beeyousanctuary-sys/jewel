/** Same 25% weekly guard the refresh-metal-prices function uses. */

export const SPOT_MOVE_LIMIT = 0.25;

const plausibleBand: Record<'XAU' | 'XAG' | 'XPT', [number, number]> = {
  XAU: [800, 20000],
  XAG: [5, 400],
  XPT: [200, 12000],
};

export const plausibleSpot = (metal: 'XAU' | 'XAG' | 'XPT', cadPerOz: number): boolean => {
  if (!Number.isFinite(cadPerOz) || cadPerOz <= 0) return false;
  const [low, high] = plausibleBand[metal];
  return cadPerOz >= low && cadPerOz <= high;
};

/** Keep the last accepted print when this week's move is larger than 25%. */
export const acceptWeeklySpot = (previousCadPerOz: number | null, nextCadPerOz: number): boolean => {
  if (!Number.isFinite(nextCadPerOz) || nextCadPerOz <= 0) return false;
  if (previousCadPerOz == null) return true;
  if (!Number.isFinite(previousCadPerOz) || previousCadPerOz <= 0) return true;
  return Math.abs(nextCadPerOz - previousCadPerOz) / previousCadPerOz <= SPOT_MOVE_LIMIT;
};
