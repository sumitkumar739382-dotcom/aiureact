-- Migration 0024: Add Seminar Hall, Institute of Science venue (safe to rerun)
-- Keeps all existing venues (including Faculty Lounge, Faculty of Law).
-- Does not move any events.
-- Does not invent a map link, coordinates, or photo.

insert into public.venues (
  id,
  name,
  description,
  live_status,
  coordinator_name,
  maps_url,
  how_to_reach
)
values (
  'seminar_hall_institute_of_science',
  'Seminar Hall, Institute of Science',
  null,
  'Open',
  null,
  null,
  null
)
on conflict (id) do update
  set name = excluded.name;
