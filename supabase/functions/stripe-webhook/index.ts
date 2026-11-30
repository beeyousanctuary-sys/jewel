// Deploy: supabase functions deploy stripe-webhook --no-verify-jwt
// Secret: STRIPE_WEBHOOK_SECRET. Stripe must send the signing header.
// Repeated event ids are ignored. A signed price that differs from the quote
// stores deposit_delta_cents from reconcileAtSigning (deposit due minus deposit paid).

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.57.4';

const clientFee = (quoteCents: number): number => Math.max(Math.round((quoteCents * 750) / 10000), 6000);
const partnerFee = (quoteCents: number): number => Math.round((quoteCents * 750) / 10000);

const hex = (bytes: ArrayBuffer): string => [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

const verified = async (payload: string, header: string, secret: string): Promise<boolean> => {
  const parts = Object.fromEntries(header.split(',').map((part) => { const [key, value] = part.split('='); return [key, value]; }));
  if (!parts.t || !parts.v1) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${parts.t}.${payload}`));
  const signatures = header.split(',').filter((part) => part.startsWith('v1=')).map((part) => part.slice(3));
  return signatures.includes(hex(mac));
};

Deno.serve(async (request) => {
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? '';
  const payload = await request.text();
  const header = request.headers.get('stripe-signature') ?? '';
  if (!secret || !(await verified(payload, header, secret))) return new Response('invalid signature', { status: 400 });
  const event = JSON.parse(payload) as { id: string; type: string; data?: { object?: { id?: string; metadata?: Record<string, string>; amount_total?: number } } };
  if (event.type !== 'checkout.session.completed') return new Response('ok');
  const session = event.data?.object;
  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');
  const { data: existing } = await supabase.from('bookings').select('id').eq('stripe_event_id', event.id).maybeSingle();
  if (existing) return new Response('ok');

  if (session?.metadata?.credit_pack) {
    const device = session.metadata.device_id;
    if (device) {
      const { data: row } = await supabase.from('render_usage').select('credits_remaining,free_used,session_id,redesigns_used').eq('user_or_device_id', device).maybeSingle();
      await supabase.from('render_usage').upsert({
        user_or_device_id: device,
        free_used: row?.free_used ?? 0,
        credits_remaining: (row?.credits_remaining ?? 0) + 15,
        session_id: row?.session_id ?? null,
        redesigns_used: row?.redesigns_used ?? 0,
        updated_at: new Date().toISOString(),
      });
    }
    await supabase.from('bookings').insert({
      brief_id: session.metadata.brief_id,
      vertical: 'jwlr',
      partner_quote_cents: 0,
      client_fee_cents: session.amount_total ?? 1000,
      partner_fee_cents: 0,
      client_total_cents: session.amount_total ?? 1000,
      deposit_cents: session.amount_total ?? 1000,
      counter_balance_due_cents: 0,
      partner_fee_to_remit_cents: 0,
      partner_net_cents: 0,
      platform_gross_cents: session.amount_total ?? 1000,
      stripe_session_id: session.id,
      stripe_event_id: event.id,
    });
    return new Response('ok');
  }

  const briefId = session?.metadata?.brief_id;
  const quoteCents = Number(session?.metadata?.partner_quote_cents || 0);
  if (!briefId || !quoteCents) return new Response('ok');
  const paid = session?.amount_total ?? 0;
  const depositDue = clientFee(quoteCents);
  const partner = partnerFee(quoteCents);
  const clientTotal = quoteCents + depositDue;
  await supabase.from('bookings').insert({
    brief_id: briefId,
    vertical: 'jwlr',
    partner_quote_cents: quoteCents,
    client_fee_cents: depositDue,
    partner_fee_cents: partner,
    client_total_cents: clientTotal,
    deposit_cents: depositDue,
    counter_balance_due_cents: clientTotal - depositDue,
    partner_fee_to_remit_cents: partner,
    partner_net_cents: quoteCents - partner,
    platform_gross_cents: depositDue + partner,
    deposit_delta_cents: depositDue - paid,
    stripe_session_id: session?.id,
    stripe_event_id: event.id,
  });
  if (paid === depositDue) {
    await supabase.from('bespoke_leads').update({ deposit_status: 'secured', deposit_amount: depositDue / 100, status: 'in_production', updated_at: new Date().toISOString() }).eq('id', briefId);
  }
  return new Response('ok');
});
