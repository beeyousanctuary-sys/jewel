/*
# Create bespoke leads table

1. New Tables
- `bespoke_leads` stores dispatched jewelry concepts for the jeweler portal.
- `id` identifies each concept.
- `client_name` stores the client-facing name for the lead.
- `category`, `configuration`, `prompt`, `estimate`, and `render_label` preserve the submitted design brief and estimate.
- `status` tracks whether the lead is awaiting review, quoted, or in production.
- `bench_notes` stores jeweler adjustments and production notes.
- `created_at` and `updated_at` track the lead lifecycle.

2. Security
- Row level security is enabled.
- This is a no-sign-in studio demo with intentionally shared portal data, so anon and authenticated clients receive separate CRUD policies.

3. Important Notes
- Configuration and estimate are JSONB snapshots so future pricing or option changes do not rewrite historical quotes.
- No existing tables or data are modified.
*/

CREATE TABLE IF NOT EXISTS public.bespoke_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_name text NOT NULL DEFAULT 'Private Client',
  category text NOT NULL,
  configuration jsonb NOT NULL DEFAULT '{}'::jsonb,
  prompt text NOT NULL DEFAULT '',
  estimate jsonb NOT NULL DEFAULT '{}'::jsonb,
  render_label text NOT NULL DEFAULT 'Bespoke concept render',
  status text NOT NULL DEFAULT 'awaiting_review',
  bench_notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.bespoke_leads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Public can view bespoke leads" ON public.bespoke_leads;
CREATE POLICY "Public can view bespoke leads" ON public.bespoke_leads
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Public can create bespoke leads" ON public.bespoke_leads;
CREATE POLICY "Public can create bespoke leads" ON public.bespoke_leads
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Public can update bespoke leads" ON public.bespoke_leads;
CREATE POLICY "Public can update bespoke leads" ON public.bespoke_leads
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Public can delete bespoke leads" ON public.bespoke_leads;
CREATE POLICY "Public can delete bespoke leads" ON public.bespoke_leads
  FOR DELETE TO anon, authenticated USING (true);

CREATE INDEX IF NOT EXISTS bespoke_leads_status_idx ON public.bespoke_leads (status);
CREATE INDEX IF NOT EXISTS bespoke_leads_created_at_idx ON public.bespoke_leads (created_at DESC);
