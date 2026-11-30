-- Weekly metal spots for the pricing engine.
--
-- Rows are pure-metal spots in Canadian dollars per troy ounce: XAU gold,
-- XAG silver, XPT platinum. 10k, 14k, and 18k keep sharing the gold spot.
-- The studio already applies alloy purity. This file does not store a
-- separate price for each karat.
--
-- Apply in the Supabase SQL editor. It is not applied from the app.
-- Then deploy the function:
--   supabase functions deploy refresh-metal-prices
-- No metals API key is required. The function reads USD spots from
-- https://api.gold-api.com/price/{XAU|XAG|XPT} and USD/CAD from the
-- Bank of Canada Valet series FXUSDCAD. Both are free and need no key.
--
-- Writes use the service role only. The browser can read metal_prices_latest,
-- which is the newest accepted print for each metal, and nothing older.
--
-- Schedule, after the function is deployed. Store the project URL and the
-- service-role key in Vault (the key never goes in this file):
--   select vault.create_secret('https://<project-ref>.supabase.co', 'project_url');
--   select vault.create_secret('<service-role-key>', 'service_role_key');
-- 14:00 UTC Monday is 06:00 Pacific Standard Time and 07:00 Pacific Daylight Time.
--
--   create extension if not exists pg_cron;
--   create extension if not exists pg_net;
--   select cron.schedule(
--     'refresh-metal-prices',
--     '0 14 * * 1',
--     $cron$
--     select net.http_post(
--       url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
--         || '/functions/v1/refresh-metal-prices',
--       headers := jsonb_build_object(
--         'Content-Type', 'application/json',
--         'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
--       ),
--       body := '{}'::jsonb,
--       timeout_milliseconds := 20000
--     );
--     $cron$
--   );
--
-- The block at the bottom schedules that job only when pg_cron, pg_net, and
-- both Vault secrets are already present. Otherwise applying this file still
-- creates the table, and the snippet above is what you run later.

create table if not exists public.metal_prices (
  id bigint generated always as identity primary key,
  metal text not null check (metal in ('XAU', 'XAG', 'XPT')),
  spot_cad_per_oz numeric not null check (spot_cad_per_oz > 0),
  fetched_at timestamptz not null default now(),
  source text not null
);

create index if not exists metal_prices_metal_fetched_idx
  on public.metal_prices (metal, fetched_at desc);

alter table public.metal_prices enable row level security;

revoke all on table public.metal_prices from public, anon, authenticated;
grant all on table public.metal_prices to service_role;

do $$
begin
  execute 'grant usage, select on sequence public.metal_prices_id_seq to service_role';
exception when undefined_table then
  null;
end $$;

drop view if exists public.metal_prices_latest;
create view public.metal_prices_latest
with (security_barrier = true, security_invoker = false) as
select distinct on (metal)
  metal,
  spot_cad_per_oz,
  fetched_at,
  source
from public.metal_prices
order by metal, fetched_at desc;

revoke all on table public.metal_prices_latest from public;
grant select on table public.metal_prices_latest to anon, authenticated, service_role;

comment on table public.metal_prices is
  'Accepted weekly CAD-per-troy-ounce spots for XAU, XAG, and XPT. Service role writes. Clients read metal_prices_latest only.';

do $schedule$
begin
  if not exists (select 1 from pg_extension where extname = 'pg_cron') then
    raise notice 'pg_cron is not enabled. Run the schedule snippet in the header after enabling it.';
    return;
  end if;
  if not exists (select 1 from pg_extension where extname = 'pg_net') then
    raise notice 'pg_net is not enabled. Run the schedule snippet in the header after enabling it.';
    return;
  end if;
  if to_regclass('vault.decrypted_secrets') is null then
    raise notice 'Vault is not available. Store project_url and service_role_key, then run the schedule snippet.';
    return;
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'project_url')
     or not exists (select 1 from vault.decrypted_secrets where name = 'service_role_key') then
    raise notice 'Vault secrets project_url and service_role_key are missing. Run the schedule snippet after creating them.';
    return;
  end if;
  begin
    perform cron.unschedule('refresh-metal-prices');
  exception when others then
    null;
  end;
  perform cron.schedule(
    'refresh-metal-prices',
    '0 14 * * 1',
    $cron$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
        || '/functions/v1/refresh-metal-prices',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key')
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 20000
    );
    $cron$
  );
exception when others then
  raise notice 'metal price schedule skipped: %', sqlerrm;
end $schedule$;
