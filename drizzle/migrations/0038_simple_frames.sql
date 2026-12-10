-- Simpler versions of the four streamers' frames. Members a streamer gives a
-- frame to (kind 'gift') wear the simple picture; the streamer keeps the full one.
--
-- Only frames still showing the full picture to members are changed, so a
-- simple picture already uploaded in the admin panel is left alone.

update public.avatar_frames set simple_path = '/frames/crochetimpact-simple.webp'
where full_path = '/frames/crochetimpact.webp' and simple_path = full_path;

update public.avatar_frames set simple_path = '/frames/aelicia-simple.webp'
where full_path = '/frames/aelicia-v2.webp' and simple_path = full_path;

update public.avatar_frames set simple_path = '/frames/dom-simple.webp'
where full_path = '/frames/dom.webp' and simple_path = full_path;

update public.avatar_frames set simple_path = '/frames/thor-simple.webp'
where full_path = '/frames/thor-v2.webp' and simple_path = full_path;
