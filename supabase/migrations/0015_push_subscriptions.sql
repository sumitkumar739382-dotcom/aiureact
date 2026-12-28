-- Migration 0015: Web Push subscriptions for new notices only
-- Stores browser push subscriptions privately (no public SELECT/UPDATE/DELETE).
-- Clients subscribe/unsubscribe via narrow SECURITY DEFINER RPCs; only the
-- service_role (used by the send-notice-push Edge Function) can read all rows.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 2048),
  p256dh text not null check (length(p256dh) between 16 and 512),
  auth text not null check (length(auth) between 8 and 256),
  user_agent text check (user_agent is null or length(user_agent) <= 512),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

-- Lock down direct table access: visitors must never list or read other users' endpoints/keys
revoke all on table public.push_subscriptions from public, anon, authenticated;
grant all on table public.push_subscriptions to service_role;

drop policy if exists "Service role manage push_subscriptions" on public.push_subscriptions;
create policy "Service role manage push_subscriptions" on public.push_subscriptions
  for all to service_role
  using (true)
  with check (true);

-- Narrow RPC for browsers to save or refresh their own subscription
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
  if v_endpoint !~ '^https://' or length(v_endpoint) > 2048 then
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

-- Narrow RPC for browsers to remove their own subscription by endpoint
create or replace function public.delete_push_subscription(p_endpoint text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_endpoint text := trim(coalesce(p_endpoint, ''));
begin
  if v_endpoint = '' then
    return;
  end if;

  delete from public.push_subscriptions
  where endpoint = v_endpoint;
end;
$$;

revoke all on function public.save_push_subscription(text, text, text, text) from public;
grant execute on function public.save_push_subscription(text, text, text, text) to anon, authenticated;

revoke all on function public.delete_push_subscription(text) from public;
grant execute on function public.delete_push_subscription(text) to anon, authenticated;
