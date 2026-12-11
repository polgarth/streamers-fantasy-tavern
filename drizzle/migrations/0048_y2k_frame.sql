-- Y2K Gaming's frame: the full picture for the streamer, the simple one for
-- the followers they give it to. Safe to run again.

insert into public.avatar_frames (name, full_path, simple_path, spark_color, hole, effect)
select 'Y2K Gaming', '/frames/y2k.webp', '/frames/y2k-simple.webp', '#3d8bff', 0.217, 'sparkles'
where not exists (select 1 from public.avatar_frames where full_path = '/frames/y2k.webp');

insert into public.frame_owners (frame_id, streamer_id)
select f.id, p.id
from public.avatar_frames f
join public.profiles p on p.username = 'Y2KGaming'
where f.full_path = '/frames/y2k.webp'
on conflict do nothing;
