-- Yearly plan: streamers may give their frame to 20% of their tag's followers
-- (at least 3) instead of 10% (at least 1). When the plan ends nobody loses a
-- frame; the streamer just can't give new ones until below the normal limit.
insert into public.premium_features (feature, min_term_months) values
  ('more_frame_gifts', 12)
on conflict (feature) do update set min_term_months = excluded.min_term_months;

create or replace function public.frame_gift_counts(_streamer uuid)
returns table (followers integer, gift_limit integer, given integer)
language sql
stable
security definer
set search_path = ''
as $$
  with f as (select count(*)::integer as n from public.tag_follows where tag_id = _streamer),
       more as (select public.has_entitlement(_streamer, 'more_frame_gifts') as yes)
  select f.n,
         case when more.yes then greatest(3, f.n / 5) else greatest(1, f.n / 10) end,
         (select count(*)::integer from public.frame_grants g where g.granted_by = _streamer and g.kind = 'gift')
  from f, more;
$$;
revoke all on function public.frame_gift_counts(uuid) from public, anon, authenticated;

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
    raise exception 'You''ve given all % of your frames (% followers). Take one back to give it to someone else.', lim.gift_limit, lim.followers using errcode = '23514';
  end if;
  new.effects := public.has_entitlement(new.granted_by, 'frame_effects');
  return new;
end;
$$;
