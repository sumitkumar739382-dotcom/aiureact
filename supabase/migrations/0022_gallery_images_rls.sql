-- Migration 0022: Align gallery_images SELECT and INSERT RLS policies with live database
-- Safe to rerun (idempotent). Does not modify UPDATE or DELETE policies.

drop policy if exists "Public read gallery_images" on public.gallery_images;
drop policy if exists "Read approved gallery_images" on public.gallery_images;
drop policy if exists "Staff read pending gallery_images" on public.gallery_images;
drop policy if exists "Staff insert gallery_images" on public.gallery_images;

create policy "Read approved gallery_images" on public.gallery_images
  for select to anon, authenticated
  using (status = 'approved');

create policy "Staff read pending gallery_images" on public.gallery_images
  for select to authenticated
  using (
    public.is_staff_with(array['super_admin'])
    or (created_by = auth.uid() and public.is_staff_with(array['tech_volunteer']))
  );

create policy "Staff insert gallery_images" on public.gallery_images
  for insert to authenticated
  with check (
    public.is_staff_with(array['super_admin'])
    or (
      public.is_staff_with(array['tech_volunteer'])
      and status = 'pending'
      and created_by = auth.uid()
    )
  );
