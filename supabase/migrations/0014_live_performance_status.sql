-- Migration 0014: Live performance status role policies & RPCs
-- Allows only super_admin and tech_volunteer to manage public.performances
-- and execute set_team_status, start_next_team, and reorder_performances.
-- Organiser and volunteer roles are explicitly denied write/RPC access.
-- Does NOT modify any existing table schema or rows.

-- 1. Row Level Security policies on public.performances
alter table public.performances enable row level security;

drop policy if exists "Public read performances" on public.performances;
create policy "Public read performances" on public.performances
  for select to anon, authenticated
  using (true);

drop policy if exists "Admin write performances" on public.performances;
drop policy if exists "Super admin write performances" on public.performances;
drop policy if exists "Live status staff write performances" on public.performances;

create policy "Live status staff write performances" on public.performances
  for all to authenticated
  using (public.is_staff_with(array['super_admin', 'tech_volunteer']))
  with check (public.is_staff_with(array['super_admin', 'tech_volunteer']));

-- 2. RPC: set_team_status (super_admin and tech_volunteer only)
create or replace function public.set_team_status(p_performance_id uuid, p_new_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_event_id text;
begin
  if p_new_status not in ('upcoming', 'live', 'done') then
    raise exception 'Invalid status: %', p_new_status;
  end if;

  if not public.is_staff_with(array['super_admin', 'tech_volunteer']) then
    raise exception 'Permission denied';
  end if;

  select event_id into v_event_id
  from public.performances
  where id = p_performance_id
  for update;

  if v_event_id is null then
    raise exception 'Performance not found';
  end if;

  -- Guarantee only one live team per event (matches performances_one_live_per_event index)
  if p_new_status = 'live' then
    update public.performances
    set status = 'done', updated_by = auth.uid(), updated_at = now()
    where event_id = v_event_id and status = 'live' and id <> p_performance_id;
  end if;

  update public.performances
  set status = p_new_status, updated_by = auth.uid(), updated_at = now()
  where id = p_performance_id;

  insert into public.audit_log (actor_id, action, target, details)
  values (
    auth.uid(),
    'set_team_status',
    p_performance_id::text,
    jsonb_build_object('event_id', v_event_id, 'status', p_new_status)
  );
end;
$$;

-- 3. RPC: start_next_team (super_admin and tech_volunteer only)
create or replace function public.start_next_team(p_event_id text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_next_id uuid;
begin
  if not public.is_staff_with(array['super_admin', 'tech_volunteer']) then
    raise exception 'Permission denied';
  end if;

  select id into v_next_id
  from public.performances
  where event_id = p_event_id and status = 'upcoming'
  order by position asc, id asc
  limit 1
  for update;

  if v_next_id is null then
    return null;
  end if;

  update public.performances
  set status = 'done', updated_by = auth.uid(), updated_at = now()
  where event_id = p_event_id and status = 'live';

  update public.performances
  set status = 'live', updated_by = auth.uid(), updated_at = now()
  where id = v_next_id;

  insert into public.audit_log (actor_id, action, target, details)
  values (
    auth.uid(),
    'start_next_team',
    p_event_id,
    jsonb_build_object('next_performance_id', v_next_id)
  );

  return v_next_id;
end;
$$;

-- 4. RPC: reorder_performances (super_admin and tech_volunteer only)
create or replace function public.reorder_performances(p_event_id text, p_ids uuid[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  i int;
begin
  if not public.is_staff_with(array['super_admin', 'tech_volunteer']) then
    raise exception 'Permission denied';
  end if;

  for i in 1..coalesce(array_length(p_ids, 1), 0) loop
    update public.performances
    set position = i, updated_by = auth.uid(), updated_at = now()
    where id = p_ids[i] and event_id = p_event_id;
  end loop;

  insert into public.audit_log (actor_id, action, target, details)
  values (
    auth.uid(),
    'reorder_performances',
    p_event_id,
    jsonb_build_object('count', coalesce(array_length(p_ids, 1), 0))
  );
end;
$$;

-- 5. Lock function execution grants
revoke all on function public.set_team_status(uuid, text) from public, anon;
grant execute on function public.set_team_status(uuid, text) to authenticated;

revoke all on function public.start_next_team(text) from public, anon;
grant execute on function public.start_next_team(text) to authenticated;

revoke all on function public.reorder_performances(text, uuid[]) from public, anon;
grant execute on function public.reorder_performances(text, uuid[]) to authenticated;
