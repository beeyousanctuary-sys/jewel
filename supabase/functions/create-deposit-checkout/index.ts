// Deploy: supabase functions deploy create-deposit-checkout
// Secret: STRIPE_SECRET_KEY (test key first). Never send it to the browser.
// Checkout amount is booking.depositCents from the same rates as commissionMath.ts.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const designDeposit = (quoteCents: number): number => Math.max(Math.round((quoteCents * 750) / 10000), 6000);
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-supabase-api-version',
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', ...corsHeaders },
});

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });
  const secret = Deno.env.get('STRIPE_SECRET_KEY');
  if (!secret) return json({ error: 'stripe_not_configured' }, 500);
  const body = await request.json().catch(() => ({})) as { briefId?: string; reapproved?: boolean; pack?: boolean };
  const origin = request.headers.get('origin') || Deno.env.get('SITE_URL') || '';
  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');

  let unitAmount = 1000;
  let name = 'Concept render credit pack';
  const metadata: Record<string, string> = { vertical: 'jwlr' };
  if (!body.pack) {
    if (!body.briefId) return json({ error: 'brief_required' }, 400);
    const { data: brief } = await supabase.from('bespoke_leads').select('id,bench_amount,quote_needs_reapproval,client_reapproved').eq('id', body.briefId).maybeSingle();
    if (!brief?.bench_amount) return json({ error: 'quote_required' }, 400);
    if (brief.quote_needs_reapproval && !body.reapproved && !brief.client_reapproved) return json({ error: 'reapproval_required' }, 409);
    const quoteCents = Math.round(Number(brief.bench_amount) * 100);
    unitAmount = designDeposit(quoteCents);
    name = 'Design & reservation deposit (credited toward your total)';
    metadata.brief_id = brief.id;
    metadata.partner_quote_cents = String(quoteCents);
  } else {
    metadata.credit_pack = 'price_1Uf1ZhPNrIXhipvF4aV7itR0';
  }

  const params = new URLSearchParams();
  params.set('mode', 'payment');
  params.set('success_url', `${origin}/commission/${body.briefId || 'studio'}?paid=1`);
  params.set('cancel_url', `${origin}/`);
  params.set('line_items[0][quantity]', '1');
  params.set('line_items[0][price_data][currency]', 'cad');
  params.set('line_items[0][price_data][unit_amount]', String(unitAmount));
  params.set('line_items[0][price_data][product_data][name]', name);
  for (const [key, value] of Object.entries(metadata)) params.set(`metadata[${key}]`, value);
  params.set('automatic_payment_methods[enabled]', 'true');

  const stripe = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params,
  });
  const session = await stripe.json();
  if (!stripe.ok) return json({ error: 'stripe_error' }, 502);
  return json({ url: session.url, amount: unitAmount });
});
