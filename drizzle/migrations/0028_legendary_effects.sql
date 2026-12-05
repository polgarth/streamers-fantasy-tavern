-- Frame effects come in two tiers. Rare (sparkles, glitch, lightning, aurora,
-- smoke) come with the 3-month plan and stay for good. Legendary (runes: a
-- ring of runes turning round the frame; crystals: small crystals orbiting it)
-- come with the yearly plan and only while it lasts: shown when the member
-- wearing the frame, or the streamer who gave it, has the yearly plan
-- (administrators always). Otherwise the frame falls back to a rare effect.
insert into public.premium_features (feature, min_term_months) values
  ('legendary_effects', 12)
on conflict (feature) do update set min_term_months = excluded.min_term_months;

alter table public.avatar_frames drop constraint if exists avatar_frame_effect;
alter table public.frame_grants drop constraint if exists frame_grant_effect_choice;
alter table public.avatar_frames
  add constraint avatar_frame_effect check (effect in ('sparkles', 'glitch', 'lightning', 'aurora', 'smoke', 'runes', 'crystals'));
alter table public.frame_grants
  add constraint frame_grant_effect_choice check (effect_choice is null or effect_choice in ('sparkles', 'glitch', 'lightning', 'aurora', 'smoke', 'runes', 'crystals'));

-- Whether legendary effects show on this frame grant right now. Also readable
-- as a column (frame_grants.legendary) in profile embeds; it reveals only
-- whether the wearer or giver has the yearly plan, which the effect shows anyway.
create or replace function public.legendary(public.frame_grants)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_entitlement($1.user_id, 'legendary_effects')
      or ($1.granted_by is not null and public.has_entitlement($1.granted_by, 'legendary_effects'));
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
  if _effect in ('runes', 'crystals') and not public.legendary(grant_row) then
    raise exception 'Legendary effects come with the yearly plan' using errcode = '42501';
  end if;
  update public.frame_grants set effect_choice = _effect where id = _grant_id;
end;
$$;
revoke all on function public.set_my_frame_effect(uuid, text) from public, anon;
grant execute on function public.set_my_frame_effect(uuid, text) to authenticated;

-- my_frames() also says whether legendary effects are open on each frame.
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
         public.legendary(g)
  from public.frame_grants g
  join public.avatar_frames f on f.id = g.frame_id
  left join public.profiles p on p.id = g.granted_by
  where g.user_id = auth.uid()
  order by g.kind, g.created_at;
$$;
revoke all on function public.my_frames() from public, anon;
grant execute on function public.my_frames() to authenticated;
