-- Migration 0025: Official programme venues, schedule, slots, and notices update
-- Safely updates venues, event metadata, event_slots IN PLACE (preserving slot IDs
-- and performances.slot_id links without deleting saved events or performances),
-- adds Senate Hall, Swatantrata Bhawan while keeping all existing venues intact,
-- and adds the Day 4 Quiz (Final) slot.
-- Safe to rerun in Supabase SQL Editor.

begin;

-- 1. Venues: add Senate Hall, Swatantrata Bhawan and rename Faculty of Visual Arts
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
  'senate_hall_swatantrata_bhawan',
  'Senate Hall, Swatantrata Bhawan',
  null,
  'Open',
  'Prof. Seema Tiwari',
  'https://maps.app.goo.gl/JBTq7K3Bby4drHuF7',
  null
)
on conflict (id) do update
  set name = excluded.name,
      coordinator_name = excluded.coordinator_name,
      maps_url = excluded.maps_url,
      updated_at = now();

update public.venues
set
  name = 'LT-1, Faculty of Visual Arts',
  updated_at = now()
where id = 'faculty_of_visual_arts';

-- 2. Update event descriptions, rules, and venue coordinators without deleting rows
update public.events
set
  description = 'Assembly Point: Agricultural Ground. Time: 01:00 PM.',
  rules = 'All participating university contingents assemble at the Agricultural Ground at 01:00 PM.',
  venue_coordinator_name = 'Prof. Seema Tiwari',
  updated_at = now()
where id = 'cultural-procession';

update public.events
set
  description = 'Schedule: 9 Jan 2027 - Quiz (Prelims) 10:00 AM, Quiz (Final) 02:30 PM. Venue: Senate Hall, Swatantrata Bhawan.',
  venue_coordinator_name = null,
  updated_at = now()
where id = 'lit-general-quiz';

update public.events
set
  description = 'Senate Hall, Swatantrata Bhawan',
  venue_coordinator_name = 'Prof. Seema Tiwari',
  updated_at = now()
where id = 'managers-meet';

update public.events
set
  venue_coordinator_name = 'Prof. Seema Tiwari',
  updated_at = now()
where id in (
  'dance-creative-choreography',
  'dance-folk-tribal',
  'theatre-skit',
  'theatre-mime',
  'fa-rangoli',
  'theatre-one-act-play'
);

update public.events
set
  venue_coordinator_name = 'Prof. Sangeeta Pandit',
  updated_at = now()
where id in (
  'music-western-instrumental',
  'dance-classical',
  'theatre-mimicry'
);

update public.events
set
  venue_coordinator_name = null,
  updated_at = now()
where id in (
  'music-classical-non-percussion',
  'music-light-vocal',
  'lit-elocution-english',
  'lit-elocution-hindi',
  'lit-debate-english',
  'lit-debate-hindi'
);

-- 3. Sync event_slots in place so existing slot IDs and performances.slot_id links stay intact
do $$
declare
  rec record;
  v_slot_id uuid;
  v_slot_id_2 uuid;
begin
  -- 3a. Single-slot updated events
  for rec in
    select * from (values
      ('managers-meet',                  1, '09:30'::time, 'senate_hall_swatantrata_bhawan'),
      ('cultural-procession',            1, '13:00'::time, 'swatantrata_bhawan'),
      ('music-classical-non-percussion', 3, '09:30'::time, 'k_n_udupa_auditorium'),
      ('music-light-vocal',              3, '14:30'::time, 'k_n_udupa_auditorium'),
      ('music-western-instrumental',     3, '09:30'::time, 'pt_onkar_nath_thakur_prekshagrih'),
      ('dance-creative-choreography',    2, '18:00'::time, 'swatantrata_bhawan'),
      ('dance-classical',                3, '14:30'::time, 'pt_onkar_nath_thakur_prekshagrih'),
      ('dance-folk-tribal',              4, '16:00'::time, 'swatantrata_bhawan'),
      ('theatre-skit',                   4, '09:30'::time, 'swatantrata_bhawan'),
      ('theatre-mime',                   3, '18:00'::time, 'swatantrata_bhawan'),
      ('theatre-mimicry',                4, '16:00'::time, 'pt_onkar_nath_thakur_prekshagrih'),
      ('fa-rangoli',                     4, '14:00'::time, 'swatantrata_bhawan'),
      ('lit-elocution-english',          2, '11:00'::time, 'senate_hall_swatantrata_bhawan'),
      ('lit-elocution-hindi',            3, '14:00'::time, 'senate_hall_swatantrata_bhawan'),
      ('lit-debate-english',             3, '10:00'::time, 'senate_hall_swatantrata_bhawan'),
      ('lit-debate-hindi',               2, '14:00'::time, 'senate_hall_swatantrata_bhawan')
    ) as t(event_id, day, start_time, venue_id)
  loop
    select id into v_slot_id
    from public.event_slots
    where event_id = rec.event_id
    order by position asc, day asc, id asc
    limit 1;

    if v_slot_id is not null then
      update public.event_slots
      set day = rec.day,
          start_time = rec.start_time,
          venue_id = rec.venue_id,
          label = '',
          position = 0
      where id = v_slot_id;
    elsif exists (select 1 from public.events where id = rec.event_id) then
      insert into public.event_slots (event_id, day, start_time, venue_id, label, position)
      values (rec.event_id, rec.day, rec.start_time, rec.venue_id, '', 0);
    end if;
  end loop;

  -- 3b. General Quiz: two Day 4 slots in Senate Hall (Prelims 10:00 AM, Final 02:30 PM)
  if exists (select 1 from public.events where id = 'lit-general-quiz') then
    select id into v_slot_id
    from public.event_slots
    where event_id = 'lit-general-quiz'
    order by position asc, day asc, start_time asc, id asc
    limit 1;

    if v_slot_id is not null then
      update public.event_slots
      set day = 4,
          start_time = '10:00'::time,
          venue_id = 'senate_hall_swatantrata_bhawan',
          label = 'Prelims',
          position = 0
      where id = v_slot_id;
    else
      insert into public.event_slots (event_id, day, start_time, venue_id, label, position)
      values ('lit-general-quiz', 4, '10:00'::time, 'senate_hall_swatantrata_bhawan', 'Prelims', 0)
      returning id into v_slot_id;
    end if;

    select id into v_slot_id_2
    from public.event_slots
    where event_id = 'lit-general-quiz'
      and id <> v_slot_id
    order by position asc, day asc, start_time asc, id asc
    limit 1;

    if v_slot_id_2 is not null then
      update public.event_slots
      set day = 4,
          start_time = '14:30'::time,
          venue_id = 'senate_hall_swatantrata_bhawan',
          label = 'Final',
          position = 1
      where id = v_slot_id_2;
    else
      insert into public.event_slots (event_id, day, start_time, venue_id, label, position)
      values ('lit-general-quiz', 4, '14:30'::time, 'senate_hall_swatantrata_bhawan', 'Final', 1);
    end if;
  end if;

  -- 3c. One Act Play: Day 2 (First 9 plays) & Day 3 (10th to last play) at Swatantrata Bhawan 09:30 AM
  if exists (select 1 from public.events where id = 'theatre-one-act-play') then
    select id into v_slot_id
    from public.event_slots
    where event_id = 'theatre-one-act-play' and day = 2
    order by position asc, id asc
    limit 1;

    if v_slot_id is not null then
      update public.event_slots
      set start_time = '09:30'::time,
          venue_id = 'swatantrata_bhawan',
          label = 'First 9 plays',
          position = 0
      where id = v_slot_id;
    else
      insert into public.event_slots (event_id, day, start_time, venue_id, label, position)
      values ('theatre-one-act-play', 2, '09:30'::time, 'swatantrata_bhawan', 'First 9 plays', 0);
    end if;

    select id into v_slot_id_2
    from public.event_slots
    where event_id = 'theatre-one-act-play' and day = 3
    order by position asc, id asc
    limit 1;

    if v_slot_id_2 is not null then
      update public.event_slots
      set start_time = '09:30'::time,
          venue_id = 'swatantrata_bhawan',
          label = '10th to last play',
          position = 1
      where id = v_slot_id_2;
    else
      insert into public.event_slots (event_id, day, start_time, venue_id, label, position)
      values ('theatre-one-act-play', 3, '09:30'::time, 'swatantrata_bhawan', '10th to last play', 1);
    end if;
  end if;
end $$;

-- 4. Update pinned schedule notice for Cultural Procession
update public.notices
set
  title = 'Cultural Procession - 01:00 PM',
  body = 'Cultural Procession at 01:00 PM. Assembly point: Agricultural Ground. Date: 6 January 2027.'
where pinned = true
  and type = 'event'
  and title like 'Cultural Procession%';

commit;
