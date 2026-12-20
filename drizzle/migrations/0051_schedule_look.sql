-- How a streamer's stream calendar looks on their profile: an accent colour
-- ('auto' follows the profile's own colours) and a tone ('shade' darkens
-- whatever is behind the calendar, 'light' lightens it).

alter table public.profiles add column if not exists schedule_accent text not null default 'auto';
alter table public.profiles add column if not exists schedule_tone text not null default 'shade';
alter table public.profiles drop constraint if exists schedule_accent_choice;
alter table public.profiles add constraint schedule_accent_choice check (
  schedule_accent in ('auto', 'gold', 'crimson', 'ember', 'emerald', 'crystal', 'sky', 'violet', 'rose', 'silver')
);
alter table public.profiles drop constraint if exists schedule_tone_choice;
alter table public.profiles add constraint schedule_tone_choice check (schedule_tone in ('shade', 'light'));

grant select (schedule_accent, schedule_tone) on public.profiles to anon, authenticated;
grant update (schedule_accent, schedule_tone) on public.profiles to authenticated;
