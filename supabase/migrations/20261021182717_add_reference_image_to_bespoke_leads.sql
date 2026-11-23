/*
# Add reference_image column to bespoke_leads

1. Modified Tables
- `bespoke_leads`: Added `reference_image` column (text, nullable) to store
  the client's uploaded reference inspiration image as a base64 data URL.
  This allows the jeweler portal to display the client's reference alongside
  the AI-generated concept render.

2. Security
- No changes to existing RLS policies. The column inherits the table's
  existing public CRUD policies (anon + authenticated, shared demo data).

3. Important Notes
- The column is nullable so existing leads without a reference image remain valid.
- No existing data is modified or lost.
*/

ALTER TABLE public.bespoke_leads
  ADD COLUMN IF NOT EXISTS reference_image text;
