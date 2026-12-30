-- Migration 0018: Allow super_admin to mark approved gallery images as featured on Home
alter table public.gallery_images
  add column if not exists status text not null default 'pending' check (status in ('pending', 'approved')),
  add column if not exists featured boolean not null default false;

create index if not exists idx_gallery_images_featured_approved
  on public.gallery_images (day, position)
  where status = 'approved' and featured = true;
