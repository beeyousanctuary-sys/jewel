/*
# Add synchronized commission workflow fields

1. Modified Tables
- `bespoke_leads.commission_id`: Human-friendly client tracking ID such as JW-8492, unique when present.
- `client_phone`, `client_email`, `preferred_region`: Contact and routing details collected during dispatch.
- `jeweler_name`, `jeweler_craftsman`, `jeweler_address`, `jeweler_phone`: Partner and post-deposit atelier details.
- `bench_amount`, `platform_fee`, `total_quote`: Quote and escrow simulation amounts in CAD.
- `consultation_windows`, `selected_window`: Jeweler availability and client's selected appointment.
- `deposit_status`, `deposit_amount`, `production_ledger_amount`: Deposit and simulated fund-split state.

2. Status State Machine
- The existing `status` column is used for `awaiting_review`, `quote_ready`, `deposit_secured`, and `declined`.
- New fields preserve the quote, appointment, and payment state without deleting existing lead data.

3. Security
- Existing shared anon/authenticated CRUD policies remain in place because this is the requested no-password demo portal.
- Realtime is enabled for the shared lead table so the client tracker and jeweler portal stay synchronized.

4. Important Notes
- All new workflow columns are nullable or have safe defaults so existing dispatched concepts remain valid.
- No existing rows are deleted or rewritten.
*/

ALTER TABLE public.bespoke_leads
  ADD COLUMN IF NOT EXISTS commission_id text,
  ADD COLUMN IF NOT EXISTS client_phone text,
  ADD COLUMN IF NOT EXISTS client_email text,
  ADD COLUMN IF NOT EXISTS preferred_region text,
  ADD COLUMN IF NOT EXISTS jeweler_name text,
  ADD COLUMN IF NOT EXISTS jeweler_craftsman text,
  ADD COLUMN IF NOT EXISTS jeweler_address text,
  ADD COLUMN IF NOT EXISTS jeweler_phone text,
  ADD COLUMN IF NOT EXISTS bench_amount numeric,
  ADD COLUMN IF NOT EXISTS platform_fee numeric,
  ADD COLUMN IF NOT EXISTS total_quote numeric,
  ADD COLUMN IF NOT EXISTS consultation_windows jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS selected_window text,
  ADD COLUMN IF NOT EXISTS deposit_status text NOT NULL DEFAULT 'awaiting_deposit',
  ADD COLUMN IF NOT EXISTS deposit_amount numeric NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS production_ledger_amount numeric NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS bespoke_leads_commission_id_key
  ON public.bespoke_leads (commission_id)
  WHERE commission_id IS NOT NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'bespoke_leads'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.bespoke_leads;
  END IF;
END $$;