-- Migration 0019: Participant Helpdesk / Query Desk & Admin Overview Counts RPC
create table if not exists public.help_queries (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'other' check (category in ('accommodation', 'schedule', 'transport', 'venue', 'other')),
  name text not null check (char_length(trim(name)) between 1 and 80),
  phone text not null check (char_length(trim(phone)) between 6 and 20),
  university text not null check (char_length(trim(university)) between 1 and 120),
  message text not null check (char_length(trim(message)) between 5 and 600),
  status text not null default 'open' check (status in ('open', 'resolved')),
  staff_note text check (staff_note is null or char_length(staff_note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.help_queries enable row level security;

revoke all on table public.help_queries from public, anon, authenticated;
grant all on table public.help_queries to service_role;
grant select, update, delete on table public.help_queries to authenticated;

drop policy if exists "Staff read help_queries" on public.help_queries;
create policy "Staff read help_queries" on public.help_queries
  for select to authenticated
  using (public.is_staff_with(array['super_admin', 'organiser']));

drop policy if exists "Staff update help_queries" on public.help_queries;
create policy "Staff update help_queries" on public.help_queries
  for update to authenticated
  using (public.is_staff_with(array['super_admin', 'organiser']))
  with check (public.is_staff_with(array['super_admin', 'organiser']));

drop policy if exists "Super admin delete help_queries" on public.help_queries;
create policy "Super admin delete help_queries" on public.help_queries
  for delete to authenticated
  using (public.is_staff_with(array['super_admin']));

create or replace function public.get_admin_overview_counts()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_push_subscribers int := 0;
  v_pending_gallery int := 0;
  v_open_lost_found int := 0;
  v_live_performances int := 0;
  v_open_queries int := 0;
begin
  if not public.is_staff_with(array['super_admin', 'organiser', 'tech_volunteer']) then
    raise exception 'Permission denied';
  end if;

  select count(*)::int into v_push_subscribers from public.push_subscriptions;
  select count(*)::int into v_pending_gallery from public.gallery_images where status = 'pending';
  select count(*)::int into v_open_lost_found from public.lost_found_items where status = 'open';
  select count(*)::int into v_live_performances from public.performances where status = 'live';
  select count(*)::int into v_open_queries from public.help_queries where status = 'open';

  return jsonb_build_object(
    'push_subscribers', v_push_subscribers,
    'pending_gallery', v_pending_gallery,
    'open_lost_found', v_open_lost_found,
    'live_performances', v_live_performances,
    'open_queries', v_open_queries
  );
end;
$$;

revoke all on function public.get_admin_overview_counts() from public;
grant execute on function public.get_admin_overview_counts() to authenticated;
