import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import type { MetalSpotCode, MetalSpotMap } from '@/utils/pricing';

const codes = new Set<MetalSpotCode>(['XAU', 'XAG', 'XPT']);

/** Latest weekly CAD-per-ounce prints. Null means the studio keeps the tuning baseline. */
export const loadLatestMetalSpots = async (): Promise<MetalSpotMap | null> => {
  const client = getSupabase();
  if (!client || !isSupabaseConfigured) return null;
  const { data, error } = await client.from('metal_prices_latest').select('metal, spot_cad_per_oz');
  if (error || !data?.length) return null;
  const spots: MetalSpotMap = {};
  for (const row of data as Array<{ metal?: string; spot_cad_per_oz?: number | string }>) {
    if (!row.metal || !codes.has(row.metal as MetalSpotCode)) continue;
    const value = typeof row.spot_cad_per_oz === 'number' ? row.spot_cad_per_oz : Number(row.spot_cad_per_oz);
    if (!Number.isFinite(value) || value <= 0) continue;
    spots[row.metal as MetalSpotCode] = value;
  }
  return Object.keys(spots).length ? spots : null;
};
