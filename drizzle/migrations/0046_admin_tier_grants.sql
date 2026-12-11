-- Administrators can give anything, at a plan tier they choose:
-- 1) a whole plan (Monthly / 3 months / Yearly) to a member, for a time or for good;
-- 2) a single frame "from" a tier: Monthly (no effects), 3 months (rare effects)
--    or Yearly (rare and legendary effects), whatever the member's own plan.

-- 1) Plans given by an administrator are 'manual' periods.
alter table public.premium_periods add column if not exists granted_by uuid references auth.users(id) on delete set null;

create or replace function public.admin_grant_plan(_user_id uuid, _term smallint, _ends_at timestamptz)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  pid uuid;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if _term not in (1, 3, 12) then
    raise exception 'Choose Monthly, 3 months or Yearly' using errcode = '22023';
  end if;
  if not exists (select 1 from public.profiles where id = _user_id) then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  if _ends_at is not null and _ends_at <= now() then
    raise exception 'Pick an end date in the future' using errcode = '22023';
  end if;
  insert into public.premium_periods (user_id, term_months, starts_at, ends_at, source, granted_by)
    values (_user_id, _term, now(), coalesce(_ends_at, 'infinity'::timestamptz), 'manual', auth.uid())
    returning id into pid;
  return pid;
end;
$$;

create or replace function public.admin_end_plan(_period_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  -- Paid plans are never touched here; refunds go through the payment provider.
  update public.premium_periods
    set ends_at = greatest(now(), starts_at + interval '1 second')
    where id = _period_id and source = 'manual' and ends_at > now();
  if not found then
    raise exception 'No active plan given by an administrator with that id' using errcode = 'P0002';
  end if;
end;
$$;
revoke all on function public.admin_grant_plan(uuid, smallint, timestamptz), public.admin_end_plan(uuid) from public, anon;
grant execute on function public.admin_grant_plan(uuid, smallint, timestamptz), public.admin_end_plan(uuid) to authenticated;

-- 2) A frame can carry its own tier (set only by administrators).
alter table public.frame_grants add column if not exists tier smallint check (tier is null or tier in (1, 3, 12));

create or replace function public.check_frame_gift()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim record;
begin
  -- Only administrators choose a tier.
  if not public.has_role(new.granted_by, 'admin') then
    new.tier := null;
  end if;
  -- Own frames come from assigning a frame to a streamer (sync_own_frame).
  if new.kind <> 'gift' and not public.has_role(new.granted_by, 'admin') then
    return new;
  end if;
  new.created_at := now();
  if public.is_banned(new.user_id) then
    raise exception 'This member is banned and can''t receive a frame' using errcode = '23514';
  end if;
  -- Administrators: no limit and no follow needed. A chosen tier decides the effects.
  if public.has_role(new.granted_by, 'admin') then
    if new.tier is not null then
      new.effects := new.tier >= 3;
    end if;
    return new;
  end if;
  -- One gift at a time per streamer, so two quick clicks can't pass the limit.
  perform pg_advisory_xact_lock(hashtextextended('frame_gift:' || new.granted_by::text, 0));
  if not exists (select 1 from public.tag_follows f where f.follower_id = new.user_id and f.tag_id = new.granted_by) then
    raise exception 'You can only give a frame to someone who follows you' using errcode = '23514';
  end if;
  select * into lim from public.frame_gift_counts(new.granted_by);
  if lim.given >= lim.gift_limit then
    raise exception 'You''ve given all % of your frames (% followers). Take one back to give it to someone else.', lim.gift_limit, lim.followers using errcode = '23514';
  end if;
  new.effects := public.has_entitlement(new.granted_by, 'frame_effects');
  return new;
end;
$$;

-- Legendary effects: a frame with its own tier is legendary only from Yearly
-- (or when the wearer has the yearly plan). Frames without a tier keep the old
-- rule: the wearer's or the giver's yearly plan.
create or replace function public.frame_legendary_open(_tier smallint, _user_id uuid, _granted_by uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select case
    when _tier is not null then _tier >= 12 or public.has_entitlement(_user_id, 'legendary_effects')
    else public.legendary_open(_user_id, _granted_by)
  end;
$$;

create or replace function public.legendary(public.frame_grants)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select coalesce($1.effect_choice, f.effect) in ('runes', 'crystals')
     and public.frame_legendary_open($1.tier, $1.user_id, $1.granted_by)
  from public.avatar_frames f
  where f.id = $1.frame_id;
$$;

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
  if _effect in ('runes', 'crystals') and not public.has_role(auth.uid(), 'admin')
     and not public.frame_legendary_open(grant_row.tier, grant_row.user_id, grant_row.granted_by) then
    raise exception 'Legendary effects come with the yearly plan' using errcode = '42501';
  end if;
  update public.frame_grants set effect_choice = _effect where id = _grant_id;
end;
$$;

-- my_frames(): legendary follows the frame's own tier when it has one.
CREATE OR REPLACE FUNCTION public.my_frames()
 RETURNS TABLE(grant_id uuid, kind text, effects boolean, full_path text, simple_path text, spark_color text, hole real, from_username text, from_display_name text, received_at timestamp with time zone, seen boolean, flag_path text, effect text, effect_choice text, effect_color text, legendary boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select g.id, g.kind, g.effects, f.full_path, f.simple_path, f.spark_color, f.hole,
         case when g.granted_by is distinct from g.user_id then p.username end,
         case when g.granted_by is distinct from g.user_id then p.display_name end,
         g.created_at, g.seen_at is not null, f.flag_path, f.effect, g.effect_choice, g.effect_color,
         public.frame_legendary_open(g.tier, g.user_id, g.granted_by)
  from public.frame_grants g
  join public.avatar_frames f on f.id = g.frame_id
  left join public.profiles p on p.id = g.granted_by
  where g.user_id = auth.uid()
  order by g.kind, g.created_at;
$function$;
revoke all on function public.my_frames() from public, anon;
grant execute on function public.my_frames() to authenticated;
revoke all on function public.frame_legendary_open(smallint, uuid, uuid) from public, anon, authenticated;
