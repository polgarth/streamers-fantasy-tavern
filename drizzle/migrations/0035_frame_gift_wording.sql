-- Since 0034 members follow a streamer rather than their tag. Same frame-gift
-- check as 0029, with the message updated to match.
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
  -- Administrators: no limit and no follow needed; they choose sparkles themselves.
  if public.has_role(new.granted_by, 'admin') then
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
