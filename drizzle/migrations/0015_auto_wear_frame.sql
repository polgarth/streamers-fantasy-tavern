-- A member who isn't wearing a frame puts on the first one they receive, so a
-- gift shows up at once. They can still change it or take it off in My profile
-- → Cosmetics.

create or replace function public.wear_first_frame()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set worn_frame_id = new.id where id = new.user_id and worn_frame_id is null;
  return new;
end;
$$;
drop trigger if exists wear_first_frame on public.frame_grants;
create trigger wear_first_frame after insert on public.frame_grants
  for each row execute function public.wear_first_frame();

-- Frames received before this change: wear the oldest one.
update public.profiles p
set worn_frame_id = (select g.id from public.frame_grants g where g.user_id = p.id order by g.created_at limit 1)
where p.worn_frame_id is null and exists (select 1 from public.frame_grants g where g.user_id = p.id);
