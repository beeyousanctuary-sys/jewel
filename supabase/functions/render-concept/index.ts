// Deploy: supabase functions deploy render-concept
// Secret: GEMINI_API_KEY (not the VITE_ key). The browser never sees it.
// Free renders are counted on render_usage keyed by IP hash plus an httpOnly cookie,
// so clearing localStorage does not grant another three.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const FREE_RENDERS = 3;
const MAX_REDESIGNS = 3;
const HOURLY_CAP = 30;
const MODEL = 'gemini-3.1-flash-image';
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
};

const json = (body: unknown, status = 200, extra: HeadersInit = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', ...corsHeaders, ...extra },
});

const sha = async (value: string): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const ipHash = await sha(ip);
  const now = Date.now();
  const { data: rate } = await supabase.from('render_rate_limits').select('window_start,hits').eq('ip_hash', ipHash).maybeSingle();
  const windowStart = rate?.window_start ? new Date(rate.window_start).getTime() : 0;
  const hits = windowStart > now - 60 * 60 * 1000 ? (rate?.hits ?? 0) + 1 : 1;
  if (hits > HOURLY_CAP) return json({ error: 'rate_limited' }, 429);
  await supabase.from('render_rate_limits').upsert({ ip_hash: ipHash, window_start: hits === 1 ? new Date().toISOString() : rate?.window_start, hits });

  const cookie = request.headers.get('cookie')?.match(/jwlr_device=([^;]+)/)?.[1];
  const deviceId = cookie || `ip:${ipHash}`;
  const body = await request.json().catch(() => ({})) as { prompt?: string; isRedesign?: boolean };
  if (!body.prompt || body.prompt.length > 8000) return json({ error: 'prompt_required' }, 400);

  const { data: row } = await supabase.from('render_usage').select('free_used,credits_remaining,session_id,redesigns_used').eq('user_or_device_id', deviceId).maybeSingle();
  const account = {
    freeUsed: row?.free_used ?? 0,
    creditsRemaining: row?.credits_remaining ?? 0,
    sessionId: row?.session_id ?? crypto.randomUUID(),
    redesignsUsed: row?.redesigns_used ?? 0,
  };
  if (body.isRedesign && account.redesignsUsed >= MAX_REDESIGNS) return json({ error: 'redesign_limit' }, 429);
  let source: 'free' | 'credit' = 'free';
  if (account.freeUsed < FREE_RENDERS) account.freeUsed += 1;
  else if (account.creditsRemaining > 0) { account.creditsRemaining -= 1; source = 'credit'; }
  else return json({ error: 'credits_required' }, 402);
  if (body.isRedesign) account.redesignsUsed += 1;

  const geminiKey = Deno.env.get('GEMINI_API_KEY');
  if (!geminiKey) return json({ error: 'render_unavailable' }, 500);
  const gemini = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${encodeURIComponent(geminiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: body.prompt }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '4:3' } } }),
  });
  if (!gemini.ok) return json({ error: 'render_failed' }, 502);
  const payload = await gemini.json();
  const inline = payload?.candidates?.[0]?.content?.parts?.find((part: { inlineData?: { data?: string; mimeType?: string } }) => part.inlineData?.data)?.inlineData;
  if (!inline?.data) return json({ error: 'render_failed' }, 502);
  await supabase.from('render_usage').upsert({
    user_or_device_id: deviceId,
    free_used: account.freeUsed,
    credits_remaining: account.creditsRemaining,
    session_id: account.sessionId,
    redesigns_used: account.redesignsUsed,
    updated_at: new Date().toISOString(),
  });
  const headers: HeadersInit = {};
  if (!cookie) headers['Set-Cookie'] = `jwlr_device=${deviceId}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=31536000`;
  return json({ image: `data:${inline.mimeType || 'image/png'};base64,${inline.data}`, source }, 200, headers);
});
