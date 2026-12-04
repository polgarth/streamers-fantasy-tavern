-- New artwork for the avatar frames, drawn without game references.
--
-- Rows are matched by the picture they still use, so a frame whose picture was
-- already replaced in the admin panel is left alone. Its name, owners and the
-- members who have it stay as they are; only the picture changes.
-- Until a simpler version is drawn, viewers wear the full picture too.

update public.avatar_frames
set full_path = '/frames/crochetimpact.webp', simple_path = '/frames/crochetimpact.webp', hole = 0.281
where full_path = '/frames/dom-2.webp';

update public.avatar_frames
set full_path = '/frames/aelicia-v2.webp', simple_path = '/frames/aelicia-v2.webp', hole = 0.293
where full_path = '/frames/aelicia.webp';

update public.avatar_frames
set full_path = '/frames/thor-v2.webp', simple_path = '/frames/thor-v2.webp', hole = 0.295, spark_color = '#7fb2ff'
where full_path = '/frames/thor.webp';

insert into public.avatar_frames (name, full_path, simple_path, spark_color, hole)
select 'Dom', '/frames/dom.webp', '/frames/dom.webp', '#e0455a', 0.285
where not exists (select 1 from public.avatar_frames where lower(name) = 'dom');
