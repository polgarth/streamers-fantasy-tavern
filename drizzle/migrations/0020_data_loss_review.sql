-- Fixes from the review of the older code: saving can't lose data.

-- Channel links are saved in one step: either the whole new list is stored or
-- nothing changes. Before, all links were deleted first and a failing insert
-- left the member with none. A live stream on a channel that was removed ends.
create or replace function public.save_my_stream_links(_links jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if jsonb_typeof(_links) <> 'array' or jsonb_array_length(_links) > 8 then
    raise exception 'Add up to 8 channels' using errcode = '22023';
  end if;
  delete from public.stream_links where profile_id = me;
  insert into public.stream_links (profile_id, platform, url, position)
  select me, link ->> 'platform', link ->> 'url', (ordinality - 1)::integer
  from jsonb_array_elements(_links) with ordinality as l(link, ordinality);
  update public.profiles set is_live = false, stream_url = null, updated_at = now()
  where id = me and stream_url is not null
    and not exists (select 1 from public.stream_links s where s.profile_id = me and s.url = public.profiles.stream_url);
end;
$$;
revoke all on function public.save_my_stream_links(jsonb) from public, anon;
grant execute on function public.save_my_stream_links(jsonb) to authenticated;

-- Skipped dates are matched to a weekly slot by their exact start. When the
-- slot moves to another day or time, or the streamer changes time zone, the
-- old skips match nothing any more: they are removed instead of lingering
-- (they also counted towards the limit of upcoming events and couldn't be
-- undone). The streamer can skip the new dates again.
create or replace function public.drop_stale_skips()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'stream_slots' then
    if new.weekday is distinct from old.weekday or new.starts is distinct from old.starts then
      delete from public.stream_events where slot_id = new.id and kind = 'skipped' and starts_at > now();
    end if;
  elsif new.timezone is distinct from old.timezone then
    delete from public.stream_events where profile_id = new.id and kind = 'skipped' and slot_id is not null and starts_at > now();
  end if;
  return new;
end;
$$;
drop trigger if exists drop_stale_skips on public.stream_slots;
create trigger drop_stale_skips after update of weekday, starts on public.stream_slots
  for each row execute function public.drop_stale_skips();
drop trigger if exists drop_stale_skips on public.profiles;
create trigger drop_stale_skips after update of timezone on public.profiles
  for each row execute function public.drop_stale_skips();
