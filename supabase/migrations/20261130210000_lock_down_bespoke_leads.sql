-- Lock down bespoke_leads.
--
-- Anonymous visitors may insert one fresh brief and nothing else. They cannot
-- read, update, or delete rows, so the public anon key no longer exposes client
-- names, phone numbers, emails, or images.
--
-- A client who kept the brief's uuid can follow up through the functions below.
-- Each function changes only the fields that step allows, and only from a legal
-- status. The uuid is the access key. The short JW- number is not.
--
-- Partners and admins sign in with Supabase Auth. Their JWT app_metadata.role
-- must be partner or admin. That claim is not user-editable. They read and
-- update under RLS. Nobody is granted DELETE.
--
-- Postgres Changes are authorized against the SELECT policy. Anonymous
-- subscribers therefore receive no insert or update events for this table.
-- Delete events are not filtered by RLS; the API cannot emit them because
-- DELETE is not granted.
--
-- Create the first partner (run in the SQL editor after the user exists):
--   update auth.users
--   set raw_app_meta_data =
--     coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"partner"}'::jsonb
--   where email = 'partner@example.com';
-- Then sign that user out and back in so the access token picks up the role.
-- Dashboard path: Authentication → Users → create user → raw app meta data
-- { "role": "partner" }. Use "admin" for the same access.

DROP POLICY IF EXISTS "Public can view bespoke leads" ON public.bespoke_leads;
DROP POLICY IF EXISTS "Public can create bespoke leads" ON public.bespoke_leads;
DROP POLICY IF EXISTS "Public can update bespoke leads" ON public.bespoke_leads;
DROP POLICY IF EXISTS "Public can delete bespoke leads" ON public.bespoke_leads;
DROP POLICY IF EXISTS "Clients can submit new briefs" ON public.bespoke_leads;
DROP POLICY IF EXISTS "Partners can read briefs" ON public.bespoke_leads;
DROP POLICY IF EXISTS "Partners can update briefs" ON public.bespoke_leads;

ALTER TABLE public.bespoke_leads ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.bespoke_leads FROM anon, authenticated;
GRANT INSERT ON public.bespoke_leads TO anon, authenticated;
GRANT SELECT, UPDATE ON public.bespoke_leads TO authenticated;

CREATE OR REPLACE FUNCTION public.is_atelier_partner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT coalesce(
    (SELECT auth.jwt()) -> 'app_metadata' ->> 'role',
    ''
  ) IN ('partner', 'admin');
$$;

REVOKE ALL ON FUNCTION public.is_atelier_partner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_atelier_partner() TO authenticated;

CREATE POLICY "Clients can submit new briefs"
ON public.bespoke_leads
FOR INSERT
TO anon, authenticated
WITH CHECK (
  status = 'awaiting_review'
  AND deposit_status = 'awaiting_deposit'
  AND deposit_amount = 0
  AND production_ledger_amount = 0
  AND bench_amount IS NULL
  AND total_quote IS NULL
  AND platform_fee IS NULL
  AND jeweler_name IS NULL
  AND jeweler_craftsman IS NULL
  AND jeweler_address IS NULL
  AND jeweler_phone IS NULL
  AND selected_window IS NULL
  AND coalesce(bench_notes, '') = ''
  AND coalesce(consultation_windows, '[]'::jsonb) = '[]'::jsonb
);

CREATE POLICY "Partners can read briefs"
ON public.bespoke_leads
FOR SELECT
TO authenticated
USING (public.is_atelier_partner());

CREATE POLICY "Partners can update briefs"
ON public.bespoke_leads
FOR UPDATE
TO authenticated
USING (public.is_atelier_partner())
WITH CHECK (
  public.is_atelier_partner()
  AND status IN (
    'awaiting_review',
    'quote_received',
    'quote_sent',
    'quote_ready',
    'deposit_secured',
    'declined',
    'in_production'
  )
);

-- No DELETE policy and no DELETE grant. Do not add one.

CREATE OR REPLACE FUNCTION public.client_get_brief(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_row public.bespoke_leads;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  SELECT * INTO found_row FROM public.bespoke_leads WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  RETURN to_jsonb(found_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.client_decline_quote(p_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_row public.bespoke_leads;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  SELECT * INTO found_row FROM public.bespoke_leads WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  IF found_row.status NOT IN ('quote_received', 'quote_sent', 'quote_ready') THEN
    RAISE EXCEPTION 'This quote can no longer be declined';
  END IF;
  UPDATE public.bespoke_leads
  SET status = 'declined', updated_at = now()
  WHERE id = p_id
  RETURNING * INTO found_row;
  RETURN to_jsonb(found_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.client_select_window(p_id uuid, p_window_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_row public.bespoke_leads;
  window_id text := trim(coalesce(p_window_id, ''));
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  IF window_id = '' OR length(window_id) > 80 THEN
    RAISE EXCEPTION 'Choose a listed fitting time';
  END IF;
  SELECT * INTO found_row FROM public.bespoke_leads WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  IF found_row.status NOT IN ('quote_received', 'quote_sent', 'quote_ready') THEN
    RAISE EXCEPTION 'A fitting time can be chosen only after a quote is ready';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce(found_row.consultation_windows, '[]'::jsonb)) AS slot
    WHERE slot ->> 'id' = window_id
  ) THEN
    RAISE EXCEPTION 'Choose a listed fitting time';
  END IF;
  UPDATE public.bespoke_leads
  SET selected_window = window_id, updated_at = now()
  WHERE id = p_id
  RETURNING * INTO found_row;
  RETURN to_jsonb(found_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.client_record_deposit(p_id uuid, p_window_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  found_row public.bespoke_leads;
  window_id text := trim(coalesce(p_window_id, ''));
  quote numeric;
  deposit_pre numeric;
  due_now numeric;
BEGIN
  IF p_id IS NULL THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  IF window_id = '' OR length(window_id) > 80 THEN
    RAISE EXCEPTION 'Choose a listed fitting time';
  END IF;
  SELECT * INTO found_row FROM public.bespoke_leads WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Brief not found';
  END IF;
  IF found_row.status NOT IN ('quote_received', 'quote_sent', 'quote_ready') THEN
    RAISE EXCEPTION 'This quote can no longer be confirmed';
  END IF;
  IF found_row.bench_amount IS NULL OR found_row.bench_amount <= 0 THEN
    RAISE EXCEPTION 'This quote can no longer be confirmed';
  END IF;
  IF NOT EXISTS (
    SELECT 1
    FROM jsonb_array_elements(coalesce(found_row.consultation_windows, '[]'::jsonb)) AS slot
    WHERE slot ->> 'id' = window_id
  ) THEN
    RAISE EXCEPTION 'Choose a listed fitting time';
  END IF;
  quote := found_row.bench_amount;
  deposit_pre := round(quote * 0.14);
  due_now := deposit_pre + round(deposit_pre * 0.05) + round(deposit_pre * 0.07);
  UPDATE public.bespoke_leads
  SET status = 'in_production',
      deposit_status = 'secured',
      deposit_amount = due_now,
      selected_window = window_id,
      updated_at = now()
  WHERE id = p_id
  RETURNING * INTO found_row;
  RETURN to_jsonb(found_row);
END;
$$;

REVOKE ALL ON FUNCTION public.client_get_brief(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.client_decline_quote(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.client_select_window(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.client_record_deposit(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.client_get_brief(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.client_decline_quote(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.client_select_window(uuid, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.client_record_deposit(uuid, text) TO anon, authenticated;

-- Postgres Changes already authorize each event with the SELECT policy above.
-- Broadcast and Presence use realtime.messages. If that table exists, partners
-- are the only authenticated role allowed to receive postgres_changes there.
-- Turn off Realtime → "Allow public access" in the Supabase dashboard as well.
-- That switch is project-wide and is not stored in this migration.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'realtime' AND table_name = 'messages'
  ) THEN
    BEGIN
      EXECUTE 'DROP POLICY IF EXISTS "Partners receive bespoke lead changes" ON realtime.messages';
      EXECUTE $policy$
        CREATE POLICY "Partners receive bespoke lead changes"
        ON realtime.messages
        FOR SELECT
        TO authenticated
        USING (
          extension = 'postgres_changes'
          AND coalesce((SELECT auth.jwt()) -> 'app_metadata' ->> 'role', '') IN ('partner', 'admin')
        )
      $policy$;
    EXCEPTION
      WHEN undefined_column OR insufficient_privilege THEN
        RAISE NOTICE 'Skipped realtime.messages policy: %', SQLERRM;
    END;
  END IF;
END $$;
