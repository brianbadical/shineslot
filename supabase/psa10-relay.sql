-- PSA 10 Values friend relay: what Brian's Claude key has spent each month for friends.
-- Run once in Supabase > SQL Editor. Only the relay (service role) can read or write it.
create table if not exists public.psa10_usage (
  month text primary key,          -- '2026-12'
  usd numeric not null default 0,
  calls integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.psa10_usage enable row level security;   -- no policies: the public key can't see it

create or replace function public.psa10_add_usage(m text, amt numeric)
returns void language sql security definer set search_path = public as $$
  insert into psa10_usage (month, usd, calls) values (m, amt, 1)
  on conflict (month) do update set usd = psa10_usage.usd + excluded.usd, calls = psa10_usage.calls + 1, updated_at = now();
$$;
revoke all on function public.psa10_add_usage(text, numeric) from public, anon, authenticated;
