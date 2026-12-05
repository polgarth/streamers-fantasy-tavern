-- A third frame effect: "lightning", small bolts that crawl around the frame
-- at random moments, for random lengths, in the frame's colour (spark_color).
alter table public.avatar_frames drop constraint if exists avatar_frame_effect;
alter table public.avatar_frames
  add constraint avatar_frame_effect check (effect in ('sparkles', 'glitch', 'lightning'));
