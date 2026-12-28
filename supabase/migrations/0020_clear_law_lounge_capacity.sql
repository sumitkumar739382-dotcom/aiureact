-- Migration 0020: Clear capacity on Faculty Lounge, Faculty of Law
update public.venues
set capacity = null
where id = 'faculty_lounge_faculty_of_law';
