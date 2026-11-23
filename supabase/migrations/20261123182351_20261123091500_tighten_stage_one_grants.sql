/*
# Tighten Stage 1 data access

1. Security changes
- Remove anonymous access from `pricing_configs` and `user_credits`.
- Keep authenticated users read-only on active pricing inputs.
- Keep authenticated users read-only on their own credit row.
- Keep render counter changes available only through the authenticated guarded function.

2. Important notes
- No rows are deleted or changed.
- Existing commission access is unchanged.
*/

REVOKE ALL ON public.pricing_configs FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.pricing_configs FROM authenticated;
GRANT SELECT ON public.pricing_configs TO authenticated;

REVOKE ALL ON public.user_credits FROM anon;
REVOKE INSERT, UPDATE, DELETE ON public.user_credits FROM authenticated;
GRANT SELECT ON public.user_credits TO authenticated;

REVOKE EXECUTE ON FUNCTION public.claim_render_credit(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_render_credit(text, boolean) TO authenticated;
