/*
# Stage 1 pricing and render controls

1. New Tables
- `pricing_configs`: authenticated users can read the current JWLR CAD pricing inputs. Each row is a named setting such as gold rate, platinum rate, alloy purity, stone tier, or labour baseline.
- `user_credits`: one private render allowance row per signed-in user. Free render usage and redesign session usage are server-tracked values; the browser cannot directly change them.

2. Seeded pricing inputs
- Current gold and platinum gram rates, casting allowance, bench labour tiers, and exponential stone price curves are stored as JSON values so the engine can be updated without a frontend release.

3. Security
- RLS is enabled on both tables.
- Pricing inputs are readable only by authenticated users.
- Credit rows are readable only by their owner.
- Credit counters are changed only through the guarded `claim_render_credit` function, which enforces a maximum of 15 free renders and 3 redesigns per session.
- Direct client inserts, updates, and deletes on credit rows are not granted.

4. Important notes
- No payment or checkout records are created in this migration.
- Existing tables and records are not removed or altered.
*/

CREATE TABLE IF NOT EXISTS public.pricing_configs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  config_key text NOT NULL UNIQUE,
  config_value jsonb NOT NULL,
  active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.pricing_configs ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.pricing_configs TO authenticated;
DROP POLICY IF EXISTS "Authenticated users can read active pricing" ON public.pricing_configs;
CREATE POLICY "Authenticated users can read active pricing"
ON public.pricing_configs FOR SELECT
TO authenticated
USING (active = true);

INSERT INTO public.pricing_configs (config_key, config_value)
VALUES
  ('metal_rates', '{"gold_per_gram_cad":164,"platinum_per_gram_cad":61,"casting_allowance_cad":350}'::jsonb),
  ('alloy_purity', '{"14k":0.585,"18k":0.75,"950_platinum":0.95,"recycled_premium":1.05}'::jsonb),
  ('bench_labour', '{"solitaire":650,"complex":950,"hand_engraved":1250,"pave_half_band":380,"paired_side_stones":520}'::jsonb),
  ('stone_curves', '{"lab_grown_diamond":{"0.5":550,"0.75":820,"1":1150,"1.25":1440,"1.5":1750,"2":2400,"2.5":3050,"3":3800},"natural_diamond":{"0.5":1650,"0.75":3200,"1":5800,"1.25":7900,"1.5":10500,"2":17500,"2.5":22000,"3":28000},"fine_colour":{"0.5":700,"0.75":950,"1":1200,"1.25":1650,"1.5":2100,"2":3400,"2.5":4300,"3":5200},"moissanite":{"0.5":220,"0.75":290,"1":350,"1.25":450,"1.5":480,"2":550,"2.5":650,"3":750}}'::jsonb),
  ('budget_tiers', '[{"key":"atelier_entry","label":"$1,800–$2,800 CAD","min":1800,"max":2800},{"key":"signature","label":"$2,800–$4,200 CAD","min":2800,"max":4200},{"key":"heirloom","label":"$4,200–$6,500 CAD","min":4200,"max":6500},{"key":"haute","label":"$6,500–$10,000+ CAD","min":6500,"max":10000}]'::jsonb)
ON CONFLICT (config_key) DO UPDATE SET config_value = EXCLUDED.config_value, updated_at = now();

CREATE TABLE IF NOT EXISTS public.user_credits (
  user_id uuid PRIMARY KEY NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  total_renders_used integer NOT NULL DEFAULT 0 CHECK (total_renders_used >= 0),
  session_redesign_count integer NOT NULL DEFAULT 0 CHECK (session_redesign_count >= 0 AND session_redesign_count <= 3),
  session_key text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.user_credits ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.user_credits TO authenticated;
DROP POLICY IF EXISTS "Users can read own render credits" ON public.user_credits;
CREATE POLICY "Users can read own render credits"
ON public.user_credits FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.claim_render_credit(p_session_key text, p_is_redesign boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  current_row public.user_credits;
  next_total integer;
  next_redesign integer;
BEGIN
  IF auth.uid() IS NULL OR p_session_key IS NULL OR length(trim(p_session_key)) < 8 OR length(trim(p_session_key)) > 120 THEN
    RAISE EXCEPTION 'Invalid render request';
  END IF;

  INSERT INTO public.user_credits (user_id, session_key)
  VALUES (auth.uid(), trim(p_session_key))
  ON CONFLICT (user_id) DO NOTHING;

  SELECT * INTO current_row
  FROM public.user_credits
  WHERE user_id = auth.uid()
  FOR UPDATE;

  next_total := current_row.total_renders_used + 1;
  next_redesign := CASE WHEN current_row.session_key = trim(p_session_key) THEN current_row.session_redesign_count ELSE 0 END;

  IF next_total > 15 THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'free_limit', 'total_renders_used', current_row.total_renders_used, 'session_redesign_count', next_redesign);
  END IF;

  IF p_is_redesign AND next_redesign >= 3 THEN
    RETURN jsonb_build_object('allowed', false, 'reason', 'session_limit', 'total_renders_used', current_row.total_renders_used, 'session_redesign_count', next_redesign);
  END IF;

  UPDATE public.user_credits
  SET total_renders_used = next_total,
      session_redesign_count = CASE WHEN current_row.session_key = trim(p_session_key) AND p_is_redesign THEN next_redesign + 1 ELSE CASE WHEN p_is_redesign THEN 1 ELSE next_redesign END END,
      session_key = trim(p_session_key),
      updated_at = now()
  WHERE user_id = auth.uid();

  RETURN jsonb_build_object('allowed', true, 'reason', 'ok', 'total_renders_used', next_total, 'session_redesign_count', CASE WHEN p_is_redesign THEN next_redesign + 1 ELSE next_redesign END);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_render_credit(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_render_credit(text, boolean) TO authenticated;
