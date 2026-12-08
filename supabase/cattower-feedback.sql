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
