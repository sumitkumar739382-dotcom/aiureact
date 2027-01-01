-- Migration 0030: Enforce Web Push endpoint hostname allowlist (SSRF protection)
-- Closes the SSRF vector in public.save_push_subscription, public.sync_push_saved_events,
-- and public.push_subscriptions by allowing only legitimate HTTPS browser push relays.
-- Safe to rerun in Supabase SQL Editor.

create or replace function public.is_allowed_push_endpoint(p_endpoint text)
returns boolean
language plpgsql
immutable
set search_path = public
as $$
declare
  v_clean text := trim(coalesce(p_endpoint, ''));
  v_lower text;
  v_host text;
  v_port text;
begin
  if v_clean = '' or length(v_clean) > 2048 then
    return false;
  end if;

  -- Reject backslashes, control chars, DEL, and whitespace anywhere in the URL
  if v_clean ~ E'[\\\\\\x01-\\x1f\\x7f\\s]' then
    return false;
  end if;

  -- Strict HTTPS authority: DNS labels only (blocks userinfo @, IPv6 brackets, trailing/double dots)
  v_lower := lower(v_clean);
  if v_lower !~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)+(:[0-9]+)?(/|$)' then
    return false;
  end if;

  v_host := substring(v_lower from '^https://([^:/?#]+)');
  v_port := substring(v_lower from '^https://[^:/?#]+:([0-9]+)');

  if v_host is null or v_host = '' then
    return false;
  end if;

  if v_port is not null and v_port <> '443' then
    return false;
  end if;

  return (
    v_host in (
      'fcm.googleapis.com',
      'android.googleapis.com',
      'fcmtoken.googleapis.com',
      'updates.push.services.mozilla.com',
      'web.push.apple.com'
    )
    or v_host ~ '^([a-z0-9-]+\.)+notify\.windows\.com$'
    or v_host ~ '^([a-z0-9-]+\.)+push\.apple\.com$'
    or v_host ~ '^([a-z0-9-]+\.)+push\.services\.mozilla\.com$'
  );
end;
$$;

revoke all on function public.is_allowed_push_endpoint(text) from public;
grant execute on function public.is_allowed_push_endpoint(text) to anon, authenticated, service_role;

-- Remove any previously stored non-allowlisted endpoints before enforcing CHECK constraint
delete from public.push_subscriptions
where not public.is_allowed_push_endpoint(endpoint);

alter table public.push_subscriptions
  drop constraint if exists push_subscriptions_endpoint_allowlist_check;

alter table public.push_subscriptions
  add constraint push_subscriptions_endpoint_allowlist_check
  check (public.is_allowed_push_endpoint(endpoint));

-- Enforce allowlist inside save_push_subscription
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_endpoint text := trim(coalesce(p_endpoint, ''));
  v_p256dh text := trim(coalesce(p_p256dh, ''));
  v_auth text := trim(coalesce(p_auth, ''));
  v_ua text := left(trim(coalesce(p_user_agent, '')), 512);
begin
  if not public.is_allowed_push_endpoint(v_endpoint) then
    raise exception 'Invalid push endpoint';
  end if;

  if length(v_p256dh) < 16 or length(v_p256dh) > 512 then
    raise exception 'Invalid p256dh key';
  end if;

  if length(v_auth) < 8 or length(v_auth) > 256 then
    raise exception 'Invalid auth key';
  end if;

  insert into public.push_subscriptions (endpoint, p256dh, auth, user_agent, updated_at)
  values (v_endpoint, v_p256dh, v_auth, nullif(v_ua, ''), now())
  on conflict (endpoint) do update
    set p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent,
        updated_at = now();
end;
$$;

-- Enforce allowlist inside sync_push_saved_events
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
  if not public.is_allowed_push_endpoint(v_endpoint) then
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

revoke all on function public.save_push_subscription(text, text, text, text) from public;
grant execute on function public.save_push_subscription(text, text, text, text) to anon, authenticated;

revoke all on function public.sync_push_saved_events(text, text[]) from public;
grant execute on function public.sync_push_saved_events(text, text[]) to anon, authenticated;
