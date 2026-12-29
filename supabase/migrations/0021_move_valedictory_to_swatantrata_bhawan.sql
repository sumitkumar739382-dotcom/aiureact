-- Migration 0021: Move Valedictory Ceremony (Day 5, 10:00 AM) to Swatantrata Bhawan
-- Run manually in Supabase SQL Editor.

begin;

update public.events
set
  description = 'Closing and prize distribution ceremony at Swatantrata Bhawan.',
  rules = 'All contingents and winners attend at Swatantrata Bhawan at 10:00 AM.',
  venue_coordinator_name = 'Prof. Seema Tiwari',
  updated_at = now()
where id = 'valedictory-ceremony';

do $$
declare
  v_slot_id uuid;
begin
  select id into v_slot_id
  from public.event_slots
  where event_id = 'valedictory-ceremony'
  order by position asc, day asc
  limit 1;

  if v_slot_id is not null then
    update public.event_slots
    set day = 5,
        start_time = '10:00'::time,
        venue_id = 'swatantrata_bhawan'
    where id = v_slot_id;
  elsif exists (select 1 from public.events where id = 'valedictory-ceremony') then
    insert into public.event_slots (event_id, day, start_time, venue_id, position)
    values ('valedictory-ceremony', 5, '10:00'::time, 'swatantrata_bhawan', 0);
  end if;
end $$;

update public.notices
set
  body = 'Valedictory Ceremony at Swatantrata Bhawan, 10 January 2027, 10:00 AM.'
where pinned = true
  and type = 'event'
  and title like 'Valedictory Ceremony%';

commit;
