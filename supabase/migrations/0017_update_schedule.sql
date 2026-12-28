-- Migration 0017: Update festival schedule from the latest tentative schedule
-- Safely updates public.event_slots in place (preserving performances.slot_id links),
-- inserts a slot row only if an event has none yet, updates affected event metadata
-- (description, rules, venue_coordinator_name), and updates pinned schedule notices.
-- Run manually in Supabase SQL Editor.

begin;

-- 1. Update event descriptions, rules, and venue coordinators for moved events
update public.events
set
  description = 'Assembly Point: Agriculture Sports Ground. Time: 12:00 PM.',
  rules = 'All participating university contingents assemble at the Agriculture Sports Ground at 12:00 PM.',
  venue_coordinator_name = 'Prof. Seema Tiwari',
  updated_at = now()
where id = 'cultural-procession';

update public.events
set
  description = 'Schedule: 9 Jan 2027 - Quiz (Prelims) 02:30 PM. Venue: Faculty Lounge, Faculty of Law.',
  updated_at = now()
where id = 'lit-general-quiz';

update public.events
set
  description = 'Closing and prize distribution ceremony at K N Udupa Auditorium.',
  rules = 'All contingents and winners attend at K N Udupa Auditorium at 10:00 AM.',
  venue_coordinator_name = null,
  updated_at = now()
where id = 'valedictory-ceremony';

update public.events set venue_coordinator_name = 'Prof. Sangeeta Pandit', updated_at = now()
where id in ('music-light-vocal', 'dance-folk-tribal', 'dance-creative-choreography');

update public.events set venue_coordinator_name = 'Prof. Seema Tiwari', updated_at = now()
where id in ('dance-classical', 'theatre-mimicry', 'fa-rangoli');

update public.events set venue_coordinator_name = null, updated_at = now()
where id = 'music-western-instrumental';

-- 2. Sync event_slots for every changed schedule item (in-place update when present, insert if missing)
do $$
declare
  rec record;
  v_slot_id uuid;
begin
  for rec in
    select * from (values
      ('cultural-procession',             1, '12:00'::time, 'swatantrata_bhawan'),
      ('music-classical-non-percussion',  2, '14:30'::time, 'k_n_udupa_auditorium'),
      ('music-light-vocal',               3, '09:30'::time, 'pt_onkar_nath_thakur_prekshagrih'),
      ('music-western-instrumental',      3, '09:30'::time, 'k_n_udupa_auditorium'),
      ('dance-folk-tribal',               3, '14:30'::time, 'pt_onkar_nath_thakur_prekshagrih'),
      ('theatre-skit',                    3, '14:30'::time, 'swatantrata_bhawan'),
      ('theatre-mimicry',                 3, '17:00'::time, 'swatantrata_bhawan'),
      ('theatre-mime',                    4, '09:30'::time, 'swatantrata_bhawan'),
      ('dance-classical',                 4, '11:30'::time, 'swatantrata_bhawan'),
      ('fa-rangoli',                      4, '14:30'::time, 'swatantrata_bhawan'),
      ('lit-general-quiz',                4, '14:30'::time, 'faculty_lounge_faculty_of_law'),
      ('dance-creative-choreography',     4, '16:30'::time, 'pt_onkar_nath_thakur_prekshagrih'),
      ('valedictory-ceremony',            5, '10:00'::time, 'k_n_udupa_auditorium')
    ) as t(event_id, day, start_time, venue_id)
  loop
    select id into v_slot_id
    from public.event_slots
    where event_id = rec.event_id
    order by position asc, day asc
    limit 1;

    if v_slot_id is not null then
      update public.event_slots
      set day = rec.day,
          start_time = rec.start_time,
          venue_id = rec.venue_id
      where id = v_slot_id;
    elsif exists (select 1 from public.events where id = rec.event_id) then
      insert into public.event_slots (event_id, day, start_time, venue_id, position)
      values (rec.event_id, rec.day, rec.start_time, rec.venue_id, 0);
    end if;
  end loop;

  -- Ensure One Act Play has both Day 2 (First 9 plays) and Day 3 (10th to last play) slots
  if exists (select 1 from public.events where id = 'theatre-one-act-play') then
    if not exists (select 1 from public.event_slots where event_id = 'theatre-one-act-play' and day = 2) then
      insert into public.event_slots (event_id, day, start_time, venue_id, label, position)
      values ('theatre-one-act-play', 2, '09:30'::time, 'swatantrata_bhawan', 'First 9 plays', 0);
    end if;
    if not exists (select 1 from public.event_slots where event_id = 'theatre-one-act-play' and day = 3) then
      insert into public.event_slots (event_id, day, start_time, venue_id, label, position)
      values ('theatre-one-act-play', 3, '09:30'::time, 'swatantrata_bhawan', '10th to last play', 1);
    end if;
  end if;
end $$;

-- 3. Update pinned schedule notices for Cultural Procession and Valedictory Ceremony
update public.notices
set
  title = 'Cultural Procession - 12:00 PM',
  body = 'Cultural Procession at 12:00 PM. Assembly point: Agriculture Sports Ground. Date: 6 January 2027.'
where pinned = true
  and type = 'event'
  and title like 'Cultural Procession%';

update public.notices
set
  body = 'Valedictory Ceremony at K N Udupa Auditorium, 10 January 2027, 10:00 AM.'
where pinned = true
  and type = 'event'
  and title like 'Valedictory Ceremony%';

commit;
