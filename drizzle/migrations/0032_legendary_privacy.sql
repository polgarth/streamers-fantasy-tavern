-- frame_grants.legendary is public for worn frames. It used to be true
-- whenever the wearer (or the giver) had the yearly plan, even with a rare
-- effect, so a member who hid the Legend badge still showed they had the plan.
-- Now the public column is true only when a legendary effect actually shows,
-- which the effect itself shows anyway. The member's own list (my_frames) and
-- the choice check keep using whether legendary effects are open.

-- Whether legendary effects are open on a grant: the wearer or the giver has
-- the yearly plan (administrators always). Internal.
create or replace function public.legendary_open(_user_id uuid, _granted_by uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_entitlement(_user_id, 'legendary_effects')
      or (_granted_by is not null and public.has_entitlement(_granted_by, 'legendary_effects'));
$$;
revoke all on function public.legendary_open(uuid, uuid) from public, anon, authenticated;

create or replace function public.legendary(public.frame_grants)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce($1.effect_choice, f.effect) in ('runes', 'crystals')
     and public.legendary_open($1.user_id, $1.granted_by)
  from public.avatar_frames f
  where f.id = $1.frame_id;
$$;
revoke all on function public.legendary(public.frame_grants) from public;
grant execute on function public.legendary(public.frame_grants) to anon, authenticated, service_role;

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
  if _effect in ('runes', 'crystals') and not public.legendary_open(grant_row.user_id, grant_row.granted_by) then
    raise exception 'Legendary effects come with the yearly plan' using errcode = '42501';
  end if;
  update public.frame_grants set effect_choice = _effect where id = _grant_id;
end;
$$;
revoke all on function public.set_my_frame_effect(uuid, text) from public, anon;
grant execute on function public.set_my_frame_effect(uuid, text) to authenticated;

-- my_frames(): same columns; legendary = whether legendary effects are open.
create or replace function public.my_frames()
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
  effect_choice text,
  effect_color text,
  legendary boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.kind, g.effects, f.full_path, f.simple_path, f.spark_color, f.hole,
         case when g.granted_by is distinct from g.user_id then p.username end,
         case when g.granted_by is distinct from g.user_id then p.display_name end,
         g.created_at, g.seen_at is not null, f.flag_path, f.effect, g.effect_choice, g.effect_color,
         public.legendary_open(g.user_id, g.granted_by)
  from public.frame_grants g
  join public.avatar_frames f on f.id = g.frame_id
  left join public.profiles p on p.id = g.granted_by
  where g.user_id = auth.uid()
  order by g.kind, g.created_at;
$$;
revoke all on function public.my_frames() from public, anon;
grant execute on function public.my_frames() to authenticated;
