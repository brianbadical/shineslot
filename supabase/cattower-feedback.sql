-- Cat Tower Survivors: player feedback from the in-game "Give feedback" screen.
-- Run once in Supabase > SQL Editor. Players can only ADD a row; nobody with the public key can read them.
-- Read the answers in Supabase > Table Editor > cattower_feedback.
create table if not exists public.cattower_feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  stars smallint not null check (stars between 1 and 5),
  diff text check (diff in ('easy','right','hard')),
  note text check (char_length(note) <= 600),
  build text check (char_length(build) <= 12),
  stats jsonb check (pg_column_size(stats) < 2000)
);
alter table public.cattower_feedback enable row level security;
drop policy if exists "anyone can send feedback" on public.cattower_feedback;
create policy "anyone can send feedback" on public.cattower_feedback for insert to anon, authenticated with check (true);
revoke all on public.cattower_feedback from anon, authenticated;
grant insert on public.cattower_feedback to anon, authenticated;

-- Daily review: lets Brian's Claude read the answers with a read-only password (only its fingerprint is stored here).
create or replace function public.cattower_feedback_read(p_key text, p_after bigint default 0)
returns setof public.cattower_feedback language sql stable security definer set search_path = public as $$
  select * from cattower_feedback
  where id > p_after and encode(sha256(convert_to(p_key, 'UTF8')), 'hex') = '5f1c42f5af4598020cbfbf0b507929adcc713dbbd98f245d1d6972793b96ca50'
  order by id limit 500;
$$;
revoke all on function public.cattower_feedback_read(text, bigint) from public;
grant execute on function public.cattower_feedback_read(text, bigint) to anon, authenticated;
