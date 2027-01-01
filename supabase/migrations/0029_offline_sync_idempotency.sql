-- Migration 0029: Idempotency keys for offline-capable forms and admin portal sync
-- Adds nullable client_request_id UUID + partial unique index on submission/feed tables
-- so retried sync requests and network timeouts can never create duplicate rows.
-- Safe to rerun in Supabase SQL Editor.

alter table public.help_queries
  add column if not exists client_request_id uuid;
create unique index if not exists help_queries_client_request_id_key
  on public.help_queries (client_request_id)
  where client_request_id is not null;

alter table public.bug_reports
  add column if not exists client_request_id uuid;
create unique index if not exists bug_reports_client_request_id_key
  on public.bug_reports (client_request_id)
  where client_request_id is not null;

alter table public.lost_found_items
  add column if not exists client_request_id uuid;
create unique index if not exists lost_found_items_client_request_id_key
  on public.lost_found_items (client_request_id)
  where client_request_id is not null;

alter table public.notices
  add column if not exists client_request_id uuid;
create unique index if not exists notices_client_request_id_key
  on public.notices (client_request_id)
  where client_request_id is not null;

alter table public.performances
  add column if not exists client_request_id uuid;
create unique index if not exists performances_client_request_id_key
  on public.performances (client_request_id)
  where client_request_id is not null;
