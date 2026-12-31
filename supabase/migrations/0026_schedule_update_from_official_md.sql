-- Migration 0026: Align venue display names and move Cultural Procession to Day 5 (10 Jan 2027)
-- Safely updates venues, event metadata, event_slots IN PLACE (preserving slot IDs
-- and performances.slot_id links without deleting saved events or performances),
-- and updates the Cultural Procession notice.
-- Safe to rerun in Supabase SQL Editor.

begin;

-- 1. Align venue display names
update public.venues
set
  name = 'Pt. Omkar Nath Thakur Auditorium',
  updated_at = now()
where id = 'pt_onkar_nath_thakur_prekshagrih';

update public.venues
set
  name = 'K.N. Udupa Auditorium',
  updated_at = now()
where id = 'k_n_udupa_auditorium';

-- 2. Update Cultural Procession event metadata
update public.events
set
  description = 'Assembly Point: Agricultural Ground. Time: 01:00 PM.',
  rules = 'All participating university contingents assemble at the Agricultural Ground at 01:00 PM on Day 5 (10 January 2027).',
  venue_coordinator_name = 'Prof. Seema Tiwari',
  updated_at = now()
where id = 'cultural-procession';

-- 3. Move Cultural Procession slot to Day 5 (01:00 PM, Swatantrata Bhawan) in place
do $$
declare
  v_slot_id uuid;
begin
  select id into v_slot_id
  from public.event_slots
  where event_id = 'cultural-procession'
  order by position asc, day asc, id asc
  limit 1;

  if v_slot_id is not null then
    update public.event_slots
    set day = 5,
        start_time = '13:00'::time,
        venue_id = 'swatantrata_bhawan',
        label = '',
        position = 0
    where id = v_slot_id;
  elsif exists (select 1 from public.events where id = 'cultural-procession') then
    insert into public.event_slots (event_id, day, start_time, venue_id, label, position)
    values ('cultural-procession', 5, '13:00'::time, 'swatantrata_bhawan', '', 0);
  end if;
end $$;

-- 4. Update pinned Cultural Procession schedule notice
update public.notices
set
  title = 'Cultural Procession - 10 Jan 2027, 01:00 PM',
  body = 'Cultural Procession at 01:00 PM. Assembly point: Agricultural Ground. Date: 10 January 2027.'
where pinned = true
  and type = 'event'
  and title like 'Cultural Procession%';

commit;
