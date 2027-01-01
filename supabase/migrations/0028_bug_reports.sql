-- Migration 0028: Footer Bug Reports (public submission via RPC, super_admin-only access)
-- Safe to rerun in Supabase SQL Editor.

create table if not exists public.bug_reports (
  id uuid primary key default gen_random_uuid(),
  summary text not null check (char_length(trim(summary)) between 3 and 120),
  description text not null check (char_length(trim(description)) between 10 and 1500),
  page_url text check (page_url is null or char_length(page_url) <= 300),
  reporter_name text check (reporter_name is null or char_length(reporter_name) <= 80),
  reporter_contact text check (reporter_contact is null or char_length(reporter_contact) <= 120),
  device_info text check (device_info is null or char_length(device_info) <= 300),
  status text not null default 'open' check (status in ('open', 'resolved')),
  staff_note text check (staff_note is null or char_length(staff_note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists bug_reports_status_created_idx
  on public.bug_reports (status, created_at desc);

alter table public.bug_reports enable row level security;

revoke all on table public.bug_reports from public, anon, authenticated;
grant all on table public.bug_reports to service_role;
grant select, update, delete on table public.bug_reports to authenticated;

drop policy if exists "Super admin read bug_reports" on public.bug_reports;
create policy "Super admin read bug_reports" on public.bug_reports
  for select to authenticated
  using (public.is_staff_with(array['super_admin']));

drop policy if exists "Super admin update bug_reports" on public.bug_reports;
create policy "Super admin update bug_reports" on public.bug_reports
  for update to authenticated
  using (public.is_staff_with(array['super_admin']))
  with check (public.is_staff_with(array['super_admin']));

drop policy if exists "Super admin delete bug_reports" on public.bug_reports;
create policy "Super admin delete bug_reports" on public.bug_reports
  for delete to authenticated
  using (public.is_staff_with(array['super_admin']));

create or replace function public.submit_bug_report(
  p_summary text,
  p_description text,
  p_page_url text default null,
  p_reporter_name text default null,
  p_reporter_contact text default null,
  p_device_info text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_summary text := left(trim(coalesce(p_summary, '')), 120);
  v_description text := left(trim(coalesce(p_description, '')), 1500);
  v_page_url text := nullif(left(trim(coalesce(p_page_url, '')), 300), '');
  v_name text := nullif(left(trim(coalesce(p_reporter_name, '')), 80), '');
  v_contact text := nullif(left(trim(coalesce(p_reporter_contact, '')), 120), '');
  v_device text := nullif(left(trim(coalesce(p_device_info, '')), 300), '');
  v_id uuid;
begin
  if char_length(v_summary) < 3 then
    raise exception 'Please enter a short bug summary (at least 3 characters).';
  end if;
  if char_length(v_description) < 10 then
    raise exception 'Please describe the issue (at least 10 characters).';
  end if;

  insert into public.bug_reports (
    summary,
    description,
    page_url,
    reporter_name,
    reporter_contact,
    device_info,
    status
  )
  values (
    v_summary,
    v_description,
    v_page_url,
    v_name,
    v_contact,
    v_device,
    'open'
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.submit_bug_report(text, text, text, text, text, text) from public;
grant execute on function public.submit_bug_report(text, text, text, text, text, text) to anon, authenticated, service_role;
