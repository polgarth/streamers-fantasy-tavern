-- The flames effect slowed pages down and is removed. In its place: "aurora",
-- a neon glow behind the frame, all the way round, shimmering unevenly like
-- the northern lights (plain CSS, cheap). Frames and members' choices that
-- used flames switch to aurora.
alter table public.avatar_frames drop constraint if exists avatar_frame_effect;
alter table public.frame_grants drop constraint if exists frame_grant_effect_choice;
update public.avatar_frames set effect = 'aurora' where effect = 'flames';
update public.frame_grants set effect_choice = 'aurora' where effect_choice = 'flames';
alter table public.avatar_frames
  add constraint avatar_frame_effect check (effect in ('sparkles', 'glitch', 'lightning', 'aurora', 'smoke'));
alter table public.frame_grants
  add constraint frame_grant_effect_choice check (effect_choice is null or effect_choice in ('sparkles', 'glitch', 'lightning', 'aurora', 'smoke'));
