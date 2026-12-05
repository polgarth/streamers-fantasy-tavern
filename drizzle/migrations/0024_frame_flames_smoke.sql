-- Two more frame effects, both only along the sides and top of the frame so
-- they never cover the avatar: "flames" (tongues of fire crawling along the
-- frame) and "smoke" (wisps rising off it), in the frame's colour.
alter table public.avatar_frames drop constraint if exists avatar_frame_effect;
alter table public.avatar_frames
  add constraint avatar_frame_effect check (effect in ('sparkles', 'glitch', 'lightning', 'flames', 'smoke'));
