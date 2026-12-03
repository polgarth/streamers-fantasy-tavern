-- Avatar frames become free; sparkles move to the 3-month plan; administrators
-- give frames to anyone without limits.
--
--   * Any streamer with a frame (assigned by an administrator) gives it to
--     followers of their tag, within 10% of followers (rounded down, at least 1).
--     No plan needed.
--   * Sparkles (frame_effects) come with the 3-month and yearly plans. As
--     before, a frame keeps its sparkles for good once it has them.
--   * Administrators give any frame to any member: no limit, no need to follow
--     a tag, full or simple version, with or without sparkles.

delete from public.premium_features where feature = 'premium_frame';
insert into public.premium_features (feature, min_term_months) values ('frame_effects', 3)
on conflict (feature) do update set min_term_months = excluded.min_term_months;

-- Administrators choose sparkles themselves; for everyone else the trigger
-- below overwrites the value.
grant insert (effects) on public.frame_grants to authenticated;

drop policy if exists "Premium streamers give frames" on public.frame_grants;
drop policy if exists "Streamers and admins give frames" on public.frame_grants;
create policy "Streamers and admins give frames" on public.frame_grants for insert to authenticated
  with check (
    granted_by = auth.uid()
    and (
      public.has_role(auth.uid(), 'admin')
      or (
        kind = 'gift' and user_id <> auth.uid()
        and exists (select 1 from public.frame_owners o where o.frame_id = frame_grants.frame_id and o.streamer_id = auth.uid())
      )
    )
  );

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
  select * into lim from public.frame_gift_limit(new.granted_by);
  if lim.given >= lim.gift_limit then
    raise exception 'You''ve given all % of your frames (10%% of % followers, at least 1). Take one back to give it to someone else.', lim.gift_limit, lim.followers using errcode = '23514';
  end if;
  new.effects := public.has_entitlement(new.granted_by, 'frame_effects');
  return new;
end;
$$;
