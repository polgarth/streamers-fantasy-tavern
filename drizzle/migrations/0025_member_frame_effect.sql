-- Members choose the effect on a frame they have (sparkles, glitch, lightning,
-- flames, smoke), instead of always getting the effect the administrator set
-- on the frame. Stored per frame they have; null = the frame's own effect.
-- Choosing only matters where the frame comes with effects (effects = true);
-- administrators may choose on any of their frames.
alter table public.frame_grants
  add column if not exists effect_choice text;
alter table public.frame_grants drop constraint if exists frame_grant_effect_choice;
alter table public.frame_grants
  add constraint frame_grant_effect_choice check (effect_choice is null or effect_choice in ('sparkles', 'glitch', 'lightning', 'flames', 'smoke'));

create or replace function public.set_my_frame_effect(_grant_id uuid, _effect text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  grant_row public.frame_grants%rowtype;
begin
  select * into grant_row from public.frame_grants where id = _grant_id and user_id = auth.uid();
  if not found then
    raise exception 'That frame isn''t yours' using errcode = '42501';
  end if;
  if not grant_row.effects and not public.has_role(auth.uid(), 'admin') then
    raise exception 'This frame doesn''t come with effects' using errcode = '42501';
  end if;
  update public.frame_grants set effect_choice = _effect where id = _grant_id;
end;
$$;
revoke all on function public.set_my_frame_effect(uuid, text) from public, anon;
grant execute on function public.set_my_frame_effect(uuid, text) to authenticated;

-- my_frames() also returns the frame's own effect choice for the member.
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
  effect text,
  effect_choice text
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.kind, g.effects, f.full_path, f.simple_path, f.spark_color, f.hole,
         case when g.granted_by is distinct from g.user_id then p.username end,
         case when g.granted_by is distinct from g.user_id then p.display_name end,
         g.created_at, g.seen_at is not null, f.flag_path, f.effect, g.effect_choice
  from public.frame_grants g
  join public.avatar_frames f on f.id = g.frame_id
  left join public.profiles p on p.id = g.granted_by
  where g.user_id = auth.uid()
  order by g.kind, g.created_at;
$$;
revoke all on function public.my_frames() from public, anon;
grant execute on function public.my_frames() to authenticated;
