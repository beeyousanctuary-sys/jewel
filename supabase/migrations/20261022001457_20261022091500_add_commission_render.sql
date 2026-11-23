/*
# Persist the approved commission render

1. Modified Tables
- `bespoke_leads.generated_image`: Stores the approved concept image data used by the client tracker and jeweler work order.

2. Security
- The column inherits the existing shared anon/authenticated CRUD policies on `bespoke_leads`.

3. Important Notes
- The column is nullable so older commissions remain valid.
- No existing records are deleted or changed.
*/

ALTER TABLE public.bespoke_leads
  ADD COLUMN IF NOT EXISTS generated_image text;