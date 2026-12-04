-- Fixes from the code review of frames and titles.

-- 1. Sparkles chosen by an administrator stay as chosen. A plan with sparkles
--    turns them on only for a streamer's own frame and the frames they gave as
--    a streamer, never for frames given by an administrator.
create or replace function public.sync_my_frame_effects()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer := 0;
begin
  if public.has_entitlement(auth.uid(), 'frame_effects') then
    update public.frame_grants set effects = true
    where not effects
      and granted_by = auth.uid()
      and ((kind = 'own' and user_id = auth.uid()) or (kind = 'gift' and not public.has_role(auth.uid(), 'admin')));
    get diagnostics changed = row_count;
  end if;
  return changed;
end;
$$;
revoke all on function public.sync_my_frame_effects() from public, anon;
grant execute on function public.sync_my_frame_effects() to authenticated;

-- 2. Titles reached through scheduled blog posts (which go live later, with no
--    trigger) are awarded when the header checks for new items, so the banner
--    and red dot show up.
drop function if exists public.my_new_items();
create function public.my_new_items()
returns table (titles integer, frames integer)
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    return query select 0, 0;
    return;
  end if;
  perform public.award_titles(auth.uid());
  return query select
    (select count(*) from public.member_titles where user_id = auth.uid() and seen_at is null)::integer,
    (select count(*) from public.frame_grants where user_id = auth.uid() and seen_at is null)::integer;
end;
$$;
revoke all on function public.my_new_items() from public, anon;
grant execute on function public.my_new_items() to authenticated;

-- 6. Frames received before "new item" notices existed (0016) are not new.
--    0016 added seen_at as empty for them; mark them as seen when received.
update public.frame_grants set seen_at = created_at where seen_at is null;

-- 7. Members see who gave them a frame whenever someone else gave it, also for
--    the full version given by an administrator (kind 'own').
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
  flag_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.kind, g.effects, f.full_path, f.simple_path, f.spark_color, f.hole,
         case when g.granted_by is distinct from g.user_id then p.username end,
         case when g.granted_by is distinct from g.user_id then p.display_name end,
         g.created_at, g.seen_at is not null, f.flag_path
  from public.frame_grants g
  join public.avatar_frames f on f.id = g.frame_id
  left join public.profiles p on p.id = g.granted_by
  where g.user_id = auth.uid()
  order by g.kind, g.created_at;
$$;
revoke all on function public.my_frames() from public, anon;
grant execute on function public.my_frames() to authenticated;

-- 9. A streamer's follower count and gifts are private: frame_gift_limit()
--    answers only for the caller (or an administrator). The gift check uses
--    frame_gift_counts(), which members can't call.
create or replace function public.frame_gift_counts(_streamer uuid)
returns table (followers integer, gift_limit integer, given integer)
language sql
stable
security definer
set search_path = ''
as $$
  with f as (select count(*)::integer as n from public.tag_follows where tag_id = _streamer)
  select f.n, greatest(1, f.n / 10),
         (select count(*)::integer from public.frame_grants g where g.granted_by = _streamer and g.kind = 'gift')
  from f;
$$;
revoke all on function public.frame_gift_counts(uuid) from public, anon, authenticated;

create or replace function public.frame_gift_limit(_streamer uuid)
returns table (followers integer, gift_limit integer, given integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if _streamer is distinct from auth.uid() and not public.has_role(auth.uid(), 'admin') then
    raise exception 'You can only see your own frame limit' using errcode = '42501';
  end if;
  return query select * from public.frame_gift_counts(_streamer);
end;
$$;
revoke all on function public.frame_gift_limit(uuid) from public, anon;
grant execute on function public.frame_gift_limit(uuid) to authenticated;

create or replace function public.check_frame_gift()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim record;
begin
  -- Own frames come from assigning a frame to a streamer (sync_own_frame).
  if new.kind <> 'gift' and not public.has_role(new.granted_by, 'admin') then
    return new;
  end if;
  new.created_at := now();
  if public.is_banned(new.user_id) then
    raise exception 'This member is banned and can''t receive a frame' using errcode = '23514';
  end if;
  -- Administrators: no limit and no tag needed; they choose sparkles themselves.
  if public.has_role(new.granted_by, 'admin') then
    return new;
  end if;
  -- One gift at a time per streamer, so two quick clicks can't pass the limit.
  perform pg_advisory_xact_lock(hashtextextended('frame_gift:' || new.granted_by::text, 0));
  if not exists (select 1 from public.tag_follows f where f.follower_id = new.user_id and f.tag_id = new.granted_by) then
    raise exception 'You can only give a frame to someone who follows your tag' using errcode = '23514';
  end if;
  select * into lim from public.frame_gift_counts(new.granted_by);
  if lim.given >= lim.gift_limit then
    raise exception 'You''ve given all % of your frames (10%% of % followers, at least 1). Take one back to give it to someone else.', lim.gift_limit, lim.followers using errcode = '23514';
  end if;
  new.effects := public.has_entitlement(new.granted_by, 'frame_effects');
  return new;
end;
$$;
