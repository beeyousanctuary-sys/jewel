CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Booking fees, partner invites, and render limits.
--
-- `briefs` in the owner's spec are the existing public.bespoke_leads rows.
-- This file does not rename that table. Quote dollars stay in bench_amount.
-- The client's total, deposit, and fees are derived with the same rates as
-- src/utils/commissionMath.ts (JWLR: 750 bps each side, minimum 6000 cents,
-- partner share invoiced after signing). This replaces the older deposit function.
--
-- Do not apply this from the app host. Run it in the Supabase SQL editor
-- after 20261130210000_lock_down_bespoke_leads.sql.
--
-- Also set secrets before deploying the functions in supabase/functions:
--   GEMINI_API_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET
-- Turn off Realtime → Allow public access if that is still on.

ALTER TABLE public.bespoke_leads
  ADD COLUMN IF NOT EXISTS quote_needs_reapproval boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS client_reapproved boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS partner_response text,
  ADD COLUMN IF NOT EXISTS partner_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS response_due_at timestamptz;

CREATE TABLE IF NOT EXISTS public.bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid REFERENCES public.bespoke_leads(id),
  vertical text NOT NULL,
  partner_quote_cents integer NOT NULL,
  client_fee_cents integer NOT NULL,
  partner_fee_cents integer NOT NULL,
  client_total_cents integer NOT NULL,
  deposit_cents integer NOT NULL,
  counter_balance_due_cents integer NOT NULL,
  partner_fee_to_remit_cents integer NOT NULL,
  partner_net_cents integer NOT NULL,
  platform_gross_cents integer NOT NULL,
  deposit_delta_cents integer,
  stripe_session_id text,
  stripe_event_id text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bookings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.bookings FROM anon, authenticated;
-- The webhook writes with the service role. No browser role can read or write this table.

CREATE TABLE IF NOT EXISTS public.render_usage (
  user_or_device_id text PRIMARY KEY,
  free_used integer NOT NULL DEFAULT 0 CHECK (free_used >= 0),
  credits_remaining integer NOT NULL DEFAULT 0 CHECK (credits_remaining >= 0),
  session_id text,
  redesigns_used integer NOT NULL DEFAULT 0 CHECK (redesigns_used >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.render_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.render_usage FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.render_rate_limits (
  ip_hash text PRIMARY KEY,
  window_start timestamptz NOT NULL DEFAULT now(),
  hits integer NOT NULL DEFAULT 0
);

ALTER TABLE public.render_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.render_rate_limits FROM anon, authenticated;

CREATE TABLE IF NOT EXISTS public.brief_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brief_id uuid NOT NULL REFERENCES public.bespoke_leads(id),
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  response text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.brief_invites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.brief_invites FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_atelier_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT coalesce((SELECT auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

REVOKE ALL ON FUNCTION public.is_atelier_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_atelier_admin() TO authenticated;

-- Partners no longer receive name, phone, or email from a table select.
REVOKE SELECT ON public.bespoke_leads FROM authenticated;
GRANT SELECT (
  id, commission_id, category, configuration, prompt, estimate, render_label,
  generated_image, reference_image, status, bench_notes, bench_amount, platform_fee,
  total_quote, consultation_windows, selected_window, deposit_status, deposit_amount,
  production_ledger_amount, jeweler_name, jeweler_craftsman, jeweler_address, jeweler_phone,
  preferred_region, created_at, updated_at, quote_needs_reapproval, client_reapproved,
  partner_response, partner_verified_at, response_due_at
) ON public.bespoke_leads TO authenticated;

CREATE OR REPLACE FUNCTION public.partner_contact(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_row public.bespoke_leads;
BEGIN
  IF NOT public.is_atelier_partner() THEN
    RAISE EXCEPTION 'Sign in as a partner';
  END IF;
  SELECT * INTO found_row FROM public.bespoke_leads WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  IF NOT public.is_atelier_admin() AND found_row.deposit_status IS DISTINCT FROM 'secured' AND found_row.status NOT IN ('in_production', 'deposit_secured') THEN
    RETURN jsonb_build_object('client_name', null, 'client_phone', null, 'client_email', null);
  END IF;
  RETURN jsonb_build_object(
    'client_name', found_row.client_name,
    'client_phone', found_row.client_phone,
    'client_email', found_row.client_email
  );
END;
$$;

REVOKE ALL ON FUNCTION public.partner_contact(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_contact(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_create_invite(p_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  raw_token text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
BEGIN
  IF NOT public.is_atelier_admin() THEN
    RAISE EXCEPTION 'Only an admin can forward a brief';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.bespoke_leads WHERE id = p_id) THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  INSERT INTO public.brief_invites (brief_id, token_hash, expires_at)
  VALUES (p_id, encode(digest(raw_token, 'sha256'), 'hex'), now() + interval '4 hours');
  UPDATE public.bespoke_leads
  SET response_due_at = now() + interval '4 hours', partner_response = 'pending', updated_at = now()
  WHERE id = p_id;
  RETURN raw_token;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_create_invite(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_create_invite(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.partner_open_invite(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_invite public.brief_invites;
  found_row public.bespoke_leads;
BEGIN
  SELECT * INTO found_invite FROM public.brief_invites WHERE brief_invites.token_hash = encode(digest(trim(coalesce(p_token, '')), 'sha256'), 'hex');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'This link is not valid';
  END IF;
  IF found_invite.used_at IS NOT NULL THEN
    RAISE EXCEPTION 'This link was already used';
  END IF;
  IF found_invite.expires_at < now() THEN
    UPDATE public.bespoke_leads SET partner_response = 'unanswered', updated_at = now() WHERE id = found_invite.brief_id AND partner_response = 'pending';
    RAISE EXCEPTION 'This link has expired';
  END IF;
  SELECT * INTO found_row FROM public.bespoke_leads WHERE id = found_invite.brief_id;
  found_row.client_name := 'Private client';
  found_row.client_phone := NULL;
  found_row.client_email := NULL;
  RETURN to_jsonb(found_row) - 'client_phone' - 'client_email' || jsonb_build_object('client_name', 'Private client');
END;
$$;

REVOKE ALL ON FUNCTION public.partner_open_invite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_open_invite(text) TO anon, authenticated;

-- partner_open_invite rejects a used token, so return the row directly instead.
CREATE OR REPLACE FUNCTION public.partner_respond_invite(p_token text, p_action text, p_quote_cents integer, p_note text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_invite public.brief_invites;
  found_row public.bespoke_leads;
  quote_dollars numeric;
  client_fee integer;
  partner_fee integer;
  outside boolean;
  floor_dollars numeric;
  ceiling_dollars numeric;
BEGIN
  IF p_action NOT IN ('accept', 'unavailable', 'question') THEN
    RAISE EXCEPTION 'Unknown response';
  END IF;
  SELECT * INTO found_invite FROM public.brief_invites WHERE brief_invites.token_hash = encode(digest(trim(coalesce(p_token, '')), 'sha256'), 'hex') FOR UPDATE;
  IF NOT FOUND OR found_invite.used_at IS NOT NULL THEN
    RAISE EXCEPTION 'This link is not valid';
  END IF;
  IF found_invite.expires_at < now() THEN
    UPDATE public.bespoke_leads SET partner_response = 'unanswered', updated_at = now() WHERE id = found_invite.brief_id AND coalesce(partner_response, 'pending') = 'pending';
    RAISE EXCEPTION 'This link has expired';
  END IF;
  IF p_action = 'unavailable' THEN
    UPDATE public.bespoke_leads SET status = 'declined', partner_response = 'unavailable', updated_at = now() WHERE id = found_invite.brief_id;
  ELSIF p_action = 'question' THEN
    UPDATE public.bespoke_leads SET partner_response = 'question', bench_notes = left(trim(coalesce(p_note, '')), 2000), updated_at = now() WHERE id = found_invite.brief_id;
  ELSE
    IF p_quote_cents IS NULL OR p_quote_cents <= 0 OR p_quote_cents % 100 <> 0 THEN
      RAISE EXCEPTION 'Enter a whole-dollar quote';
    END IF;
    quote_dollars := p_quote_cents / 100.0;
    client_fee := greatest(round(p_quote_cents * 750 / 10000.0)::integer, 6000);
    partner_fee := round(p_quote_cents * 750 / 10000.0)::integer;
    SELECT coalesce((estimate ->> 'total')::numeric, 0), coalesce((estimate ->> 'maxEstimate')::numeric, 0)
      INTO floor_dollars, ceiling_dollars
      FROM public.bespoke_leads WHERE id = found_invite.brief_id;
    outside := floor_dollars > 0 AND (quote_dollars < floor_dollars OR quote_dollars > ceiling_dollars);
    UPDATE public.bespoke_leads
    SET status = 'quote_received',
        bench_amount = quote_dollars,
        total_quote = (p_quote_cents + client_fee) / 100.0,
        platform_fee = partner_fee / 100.0,
        deposit_amount = client_fee / 100.0,
        quote_needs_reapproval = outside,
        client_reapproved = false,
        partner_response = 'accepted',
        bench_notes = left(trim(coalesce(p_note, '')), 2000),
        updated_at = now()
    WHERE id = found_invite.brief_id;
  END IF;
  UPDATE public.brief_invites SET used_at = now(), response = p_action WHERE id = found_invite.id;
  SELECT * INTO found_row FROM public.bespoke_leads WHERE id = found_invite.brief_id;
  RETURN to_jsonb(found_row) - 'client_phone' - 'client_email' || jsonb_build_object('client_name', 'Private client');
END;
$$;

REVOKE ALL ON FUNCTION public.partner_respond_invite(text, text, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.partner_respond_invite(text, text, integer, text) TO anon, authenticated;

DROP FUNCTION IF EXISTS public.client_record_deposit(uuid, text);

CREATE FUNCTION public.client_record_deposit(p_id uuid, p_window_id text, p_reapproved boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_row public.bespoke_leads;
  window_id text := trim(coalesce(p_window_id, ''));
  quote_cents integer;
  client_fee integer;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  IF window_id = '' OR length(window_id) > 80 THEN
    RAISE EXCEPTION 'Choose a listed fitting time';
  END IF;
  SELECT * INTO found_row FROM public.bespoke_leads WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR found_row.status NOT IN ('quote_received', 'quote_sent', 'quote_ready') THEN
    RAISE EXCEPTION 'This quote can no longer be confirmed';
  END IF;
  IF found_row.bench_amount IS NULL OR found_row.bench_amount <= 0 THEN
    RAISE EXCEPTION 'This quote can no longer be confirmed';
  END IF;
  IF found_row.quote_needs_reapproval AND NOT coalesce(p_reapproved, false) THEN
    RAISE EXCEPTION 'Approve the quote before the deposit is requested';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM jsonb_array_elements(coalesce(found_row.consultation_windows, '[]'::jsonb)) AS slot
    WHERE slot ->> 'id' = window_id
  ) THEN
    RAISE EXCEPTION 'Choose a listed fitting time';
  END IF;
  quote_cents := round(found_row.bench_amount * 100)::integer;
  client_fee := greatest(round(quote_cents * 750 / 10000.0)::integer, 6000);
  UPDATE public.bespoke_leads
  SET status = 'in_production',
      deposit_status = 'secured',
      deposit_amount = client_fee / 100.0,
      client_reapproved = true,
      selected_window = window_id,
      updated_at = now()
  WHERE id = p_id
  RETURNING * INTO found_row;
  RETURN to_jsonb(found_row);
END;
$$;

REVOKE ALL ON FUNCTION public.client_record_deposit(uuid, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.client_record_deposit(uuid, text, boolean) TO anon, authenticated;
