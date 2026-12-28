-- Migration 0016: Server-side 30-minute saved event push reminders
-- Adds saved_event_ids and reminded_event_keys to public.push_subscriptions
-- and exposes a narrow SECURITY DEFINER RPC for browsers to sync their saved
-- event IDs for their own push endpoint.

alter table public.push_subscriptions
  add column if not exists saved_event_ids text[] not null default '{}',
  add column if not exists reminded_event_keys text[] not null default '{}';

alter table public.push_subscriptions
  drop constraint if exists push_subscriptions_saved_event_ids_cap;

alter table public.push_subscriptions
  add constraint push_subscriptions_saved_event_ids_cap
  check (coalesce(cardinality(saved_event_ids), 0) <= 100);

create or replace function public.sync_push_saved_events(
  p_endpoint text,
  p_saved_event_ids text[]
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_endpoint text := trim(coalesce(p_endpoint, ''));
  v_ids text[];
begin
  if v_endpoint !~ '^https://' or length(v_endpoint) > 2048 then
    raise exception 'Invalid push endpoint';
  end if;

  select coalesce(array_agg(distinct clean_id), '{}')
  into v_ids
  from (
    select left(trim(x), 120) as clean_id
    from unnest(coalesce(p_saved_event_ids, '{}')) as x
    where trim(x) <> ''
    limit 100
  ) s;

  update public.push_subscriptions
  set saved_event_ids = v_ids,
      updated_at = now()
  where endpoint = v_endpoint;
end;
$$;

revoke all on function public.sync_push_saved_events(text, text[]) from public;
grant execute on function public.sync_push_saved_events(text, text[]) to anon, authenticated;

-- Optional: To run automatically every 5 minutes in Supabase (requires pg_cron + pg_net):
-- select cron.schedule(
--   'send-event-reminders-every-5m',
--   '*/5 * * * *',
--   $$
--   select net.http_post(
--     url := 'https://<YOUR_PROJECT_REF>.supabase.co/functions/v1/send-event-reminders',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', '<YOUR_CRON_SECRET>'
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
