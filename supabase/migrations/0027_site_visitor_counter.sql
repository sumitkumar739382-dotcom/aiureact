-- Migration 0027: Public site visitor counter for the footer
-- Exposes a single-row counter table readable by everyone and an atomic
-- SECURITY DEFINER RPC to increment once per visitor session.
-- Safe to rerun in Supabase SQL Editor.

create table if not exists public.site_stats (
  id text primary key,
  visit_count bigint not null default 0 check (visit_count >= 0),
  updated_at timestamptz not null default now()
);

insert into public.site_stats (id, visit_count, updated_at)
values ('main', 0, now())
on conflict (id) do nothing;

alter table public.site_stats enable row level security;

revoke all on table public.site_stats from public, anon, authenticated;
grant select on table public.site_stats to anon, authenticated;
grant select, insert, update on table public.site_stats to service_role;

drop policy if exists site_stats_public_read on public.site_stats;
create policy site_stats_public_read
  on public.site_stats
  for select
  using (id = 'main');

create or replace function public.increment_site_visits()
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count bigint;
begin
  insert into public.site_stats (id, visit_count, updated_at)
  values ('main', 1, now())
  on conflict (id) do update
  set visit_count = public.site_stats.visit_count + 1,
      updated_at = now()
  returning visit_count into v_count;

  return v_count;
end;
$$;

revoke all on function public.increment_site_visits() from public;
grant execute on function public.increment_site_visits() to anon, authenticated, service_role;
