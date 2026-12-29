-- Migration 0021: Allow all staff roles to view Lost & Found and Helpdesk Queries,
-- while restricting updates/deletes on both strictly to super_admin.

drop policy if exists "Staff read lost_found_items" on public.lost_found_items;
create policy "Staff read lost_found_items" on public.lost_found_items
  for select to authenticated
  using (public.is_staff_with(array['super_admin', 'organiser', 'tech_volunteer', 'volunteer']));

drop policy if exists "Staff read help_queries" on public.help_queries;
create policy "Staff read help_queries" on public.help_queries
  for select to authenticated
  using (public.is_staff_with(array['super_admin', 'organiser', 'tech_volunteer', 'volunteer']));

drop policy if exists "Staff update help_queries" on public.help_queries;
drop policy if exists "Super admin update help_queries" on public.help_queries;
create policy "Super admin update help_queries" on public.help_queries
  for update to authenticated
  using (public.is_staff_with(array['super_admin']))
  with check (public.is_staff_with(array['super_admin']));
