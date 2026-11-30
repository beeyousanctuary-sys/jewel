// Deploy: supabase functions deploy refresh-metal-prices
// No metals API key. USD spots come from gold-api.com (no key).
// USD/CAD comes from the Bank of Canada Valet series FXUSDCAD (no key).
// Supabase injects SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.
// Callers must send that service-role key. The Monday cron does.
// A print more than 25% away from the last accepted week is skipped.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const CODES = ['XAU', 'XAG', 'XPT'] as const;
type Code = (typeof CODES)[number];
const MOVE_LIMIT = 0.25;
const SOURCE = 'gold-api.com USD spot × Bank of Canada Valet FXUSDCAD';
const BANDS: Record<Code, [number, number]> = {
  XAU: [800, 20000],
  XAG: [5, 400],
  XPT: [200, 12000],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

const plausible = (metal: Code, cadPerOz: number): boolean => {
  if (!Number.isFinite(cadPerOz) || cadPerOz <= 0) return false;
  const [low, high] = BANDS[metal];
  return cadPerOz >= low && cadPerOz <= high;
};

const acceptMove = (previous: number | null, next: number): boolean => {
  if (!Number.isFinite(next) || next <= 0) return false;
  if (previous == null || !Number.isFinite(previous) || previous <= 0) return true;
  return Math.abs(next - previous) / previous <= MOVE_LIMIT;
};

const usdPrice = async (code: Code): Promise<number> => {
  const response = await fetch(`https://api.gold-api.com/price/${code}`, { headers: { accept: 'application/json' } });
  if (!response.ok) throw new Error(`${code} ${response.status}`);
  const body = await response.json() as { price?: number; symbol?: string };
  const price = Number(body.price);
  if (!Number.isFinite(price) || price <= 0 || body.symbol !== code) throw new Error(`${code} price`);
  return price;
};

const usdCad = async (): Promise<number> => {
  const response = await fetch('https://www.bankofcanada.ca/valet/observations/FXUSDCAD/json?recent=1');
  if (!response.ok) throw new Error(`fx ${response.status}`);
  const body = await response.json() as { observations?: Array<{ FXUSDCAD?: { v?: string } }> };
  const rate = Number(body.observations?.[0]?.FXUSDCAD?.v);
  if (!(rate > 0.5 && rate < 3)) throw new Error('fx rate');
  return rate;
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!serviceKey || request.headers.get('authorization') !== `Bearer ${serviceKey}`) return json({ error: 'unauthorized' }, 401);
  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', serviceKey);

  let rate: number;
  try {
    rate = await usdCad();
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'fx failed' }, 502);
  }

  const { data: previousRows, error: readError } = await supabase
    .from('metal_prices')
    .select('metal, spot_cad_per_oz, fetched_at')
    .order('fetched_at', { ascending: false })
    .limit(30);
  if (readError) return json({ error: readError.message }, 500);
  const previous = new Map<string, number>();
  for (const row of previousRows ?? []) {
    if (!previous.has(row.metal)) previous.set(row.metal, Number(row.spot_cad_per_oz));
  }

  const inserted: string[] = [];
  const kept: string[] = [];
  const failed: string[] = [];
  for (const code of CODES) {
    try {
      const cad = (await usdPrice(code)) * rate;
      if (!plausible(code, cad) || !acceptMove(previous.get(code) ?? null, cad)) {
        kept.push(code);
        continue;
      }
      const { error } = await supabase.from('metal_prices').insert({
        metal: code,
        spot_cad_per_oz: Number(cad.toFixed(4)),
        source: SOURCE,
      });
      if (error) failed.push(code);
      else inserted.push(code);
    } catch {
      failed.push(code);
    }
  }
  return json({ source: SOURCE, usd_cad: rate, inserted, kept, failed });
});
