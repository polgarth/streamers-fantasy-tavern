-- Frames get a choice of effect. "sparkles" (as before) or "glitch": short
-- film-style glitches, vertical green bands that tear the picture for a moment,
-- edged with a thin neon line in the frame's colour (spark_color). Who sees the
-- effect is unchanged: frame_grants.effects.
alter table public.avatar_frames
  add column if not exists effect text not null default 'sparkles';
alter table public.avatar_frames drop constraint if exists avatar_frame_effect;
alter table public.avatar_frames
  add constraint avatar_frame_effect check (effect in ('sparkles', 'glitch'));

-- my_frames() also returns the effect (a new column, so drop and create).
drop function if exists public.my_frames();
create function public.my_frames()
returns table (
  grant_id uuid,
  kind text,
  effects boolean,
  full_path text,
  simple_path text,
  spark_color text,
  hole real,
  from_username text,
  from_display_name text,
  received_at timestamptz,
  seen boolean,
  flag_path text,
  effect text
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.kind, g.effects, f.full_path, f.simple_path, f.spark_color, f.hole,
         case when g.granted_by is distinct from g.user_id then p.username end,
         case when g.granted_by is distinct from g.user_id then p.display_name end,
         g.created_at, g.seen_at is not null, f.flag_path, f.effect
  from public.frame_grants g
  join public.avatar_frames f on f.id = g.frame_id
  left join public.profiles p on p.id = g.granted_by
  where g.user_id = auth.uid()
  order by g.kind, g.created_at;
$$;
revoke all on function public.my_frames() from public, anon;
grant execute on function public.my_frames() to authenticated;
