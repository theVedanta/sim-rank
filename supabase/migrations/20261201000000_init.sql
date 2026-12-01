-- Campus Sims: schema, RLS, realtime.
-- Run once in the Supabase SQL editor (or `supabase db push`).

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.sims (
  id             uuid primary key default gen_random_uuid(),
  school         text not null check (char_length(school) between 1 and 80),
  url            text not null unique check (url ~ '^https?://'),
  creator_handle text check (creator_handle is null or creator_handle ~ '^[A-Za-z0-9_]{1,15}$'),
  title          text check (title is null or char_length(title) <= 200),
  og_image       text check (og_image is null or og_image ~ '^https?://'),
  created_at     timestamptz not null default now(),
  hidden         boolean not null default false,
  -- materialized count(votes), kept exact by the trigger below
  score          integer not null default 0,
  submitted_by   uuid default auth.uid() references auth.users (id) on delete set null
);

create index if not exists sims_rank_idx on public.sims (score desc, created_at desc) where not hidden;
create index if not exists sims_new_idx  on public.sims (created_at desc) where not hidden;

create table if not exists public.votes (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sim_id     uuid not null references public.sims (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, sim_id)
);

create index if not exists votes_sim_idx on public.votes (sim_id);

-- Admin allowlist (emails). Add rows by hand in the SQL editor.
create table if not exists public.admins (
  email text primary key
);

-- ---------------------------------------------------------------------------
-- Score = count(votes), maintained by trigger
-- ---------------------------------------------------------------------------

create or replace function public.sync_sim_score()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.sims set score = score + 1 where id = new.sim_id;
  elsif tg_op = 'DELETE' then
    update public.sims set score = greatest(score - 1, 0) where id = old.sim_id;
  end if;
  return null;
end;
$$;

drop trigger if exists votes_sync_score on public.votes;
create trigger votes_sync_score
after insert or delete on public.votes
for each row execute function public.sync_sim_score();

-- Readable count view, if you prefer a view over the column.
create or replace view public.sim_scores
with (security_invoker = true) as
select s.id as sim_id, count(v.sim_id)::int as score
from public.sims s
left join public.votes v on v.sim_id = s.id
group by s.id;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

alter table public.sims   enable row level security;
alter table public.votes  enable row level security;
alter table public.admins enable row level security; -- no policies: nobody reads it through the API

-- sims: anyone reads visible rows; admins read everything
drop policy if exists "sims read" on public.sims;
create policy "sims read" on public.sims
  for select using (not hidden or public.is_admin());

-- sims: signed-in users insert, as themselves, with a zero score, not hidden
drop policy if exists "sims insert" on public.sims;
create policy "sims insert" on public.sims
  for insert to authenticated
  with check (submitted_by = auth.uid() and score = 0 and hidden = false);

-- sims: only admins update or delete (e.g. set hidden = true for spam)
drop policy if exists "sims admin update" on public.sims;
create policy "sims admin update" on public.sims
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "sims admin delete" on public.sims;
create policy "sims admin delete" on public.sims
  for delete to authenticated
  using (public.is_admin());

-- votes: anyone reads; signed-in users insert and delete only their own
drop policy if exists "votes read" on public.votes;
create policy "votes read" on public.votes
  for select using (true);

drop policy if exists "votes insert own" on public.votes;
create policy "votes insert own" on public.votes
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "votes delete own" on public.votes;
create policy "votes delete own" on public.votes
  for delete to authenticated
  using (user_id = auth.uid());

-- Column privileges: clients may never write score/hidden/created_at directly,
-- except admins toggling hidden through the update policy.
revoke insert, update on public.sims from anon, authenticated;
grant insert (school, url, creator_handle, title, og_image) on public.sims to authenticated;
grant update (school, creator_handle, title, og_image, hidden) on public.sims to authenticated;
revoke update on public.votes from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: live scores and new sims
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'sims'
  ) then
    alter publication supabase_realtime add table public.sims;
  end if;
end $$;
