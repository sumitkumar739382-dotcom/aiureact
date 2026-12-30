-- Migration 0023: Day-wise Daily Bites newsletter
-- Public read; super_admin and organiser can insert, update, and delete editions.
-- Safe to rerun (idempotent).

create table if not exists public.daily_bites (
  id uuid primary key default gen_random_uuid(),
  day integer not null unique check (day between 1 and 5),
  headline text not null check (char_length(trim(headline)) between 1 and 120),
  summary text not null check (char_length(trim(summary)) between 1 and 1200),
  highlights text[] not null default '{}',
  updated_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_daily_bites_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

drop trigger if exists trg_daily_bites_updated_at on public.daily_bites;
create trigger trg_daily_bites_updated_at
  before insert or update on public.daily_bites
  for each row execute function public.set_daily_bites_updated_at();

alter table public.daily_bites enable row level security;

revoke all on table public.daily_bites from public, anon, authenticated;
grant all on table public.daily_bites to service_role;
grant select on table public.daily_bites to anon, authenticated;
grant insert, update, delete on table public.daily_bites to authenticated;

drop policy if exists "Public read daily_bites" on public.daily_bites;
create policy "Public read daily_bites" on public.daily_bites
  for select to anon, authenticated
  using (true);

drop policy if exists "Staff insert daily_bites" on public.daily_bites;
create policy "Staff insert daily_bites" on public.daily_bites
  for insert to authenticated
  with check (public.is_staff_with(array['super_admin', 'organiser']));

drop policy if exists "Staff update daily_bites" on public.daily_bites;
create policy "Staff update daily_bites" on public.daily_bites
  for update to authenticated
  using (public.is_staff_with(array['super_admin', 'organiser']))
  with check (public.is_staff_with(array['super_admin', 'organiser']));

drop policy if exists "Staff delete daily_bites" on public.daily_bites;
create policy "Staff delete daily_bites" on public.daily_bites
  for delete to authenticated
  using (public.is_staff_with(array['super_admin', 'organiser']));
