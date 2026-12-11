-- Twitch connection (2026-12-11).
--
-- A streamer connects their Twitch account by signing in with Twitch. That
-- proves the channel is theirs (their Twitch link shows as verified) and lets
-- the site follow the channel: Twitch tells the Worker when the stream starts
-- or ends (EventSub), and the Worker refreshes the title, game and viewer
-- count while people browse. Going live this way also sends the live
-- notifications, exactly like pressing Go live.
--
-- Everything the Worker writes goes through the functions below, which need
-- the Worker's key (the same secret as the visit statistics,
-- site_stats_ingest_keys). Members can't call them.

-- The Worker's key, checked inside the functions below. Not callable directly.
create or replace function public.is_worker_key(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.site_stats_ingest_keys k
    where k.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')
  );
$$;
revoke all on function public.is_worker_key(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Connected Twitch accounts. The login is public (it's on the streamer's
-- channel link anyway); the EventSub subscription ids are not.
create table if not exists public.twitch_connections (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  twitch_user_id text not null unique,
  login text not null,
  display_name text not null,
  connected_at timestamptz not null default now(),
  subscription_ids text[] not null default '{}',
  constraint twitch_user_id_shape check (twitch_user_id ~ '^[0-9]{1,20}$'),
  constraint twitch_login_shape check (login ~ '^[a-z0-9_]{1,25}$'),
  constraint twitch_display_name_length check (char_length(display_name) between 1 and 50)
);

alter table public.twitch_connections enable row level security;
revoke all on public.twitch_connections from anon, authenticated;
grant select (profile_id, login, display_name, connected_at) on public.twitch_connections to anon, authenticated;
grant all on public.twitch_connections to service_role;
drop policy if exists "Connected channels are public" on public.twitch_connections;
create policy "Connected channels are public" on public.twitch_connections for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------
-- What a live stream is about, shown on live cards. Only for streams the site
-- can read (connected Twitch accounts for now). Removed when the stream ends.
create table if not exists public.stream_status (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  platform text not null,
  title text,
  game text,
  viewers integer,
  thumbnail_url text,
  started_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint stream_status_platform check (platform in ('twitch', 'youtube')),
  constraint stream_status_title_length check (char_length(title) <= 300),
  constraint stream_status_game_length check (char_length(game) <= 200),
  constraint stream_status_viewers check (viewers >= 0),
  constraint stream_status_thumbnail check (thumbnail_url ~ '^https://' and char_length(thumbnail_url) <= 500)
);

alter table public.stream_status enable row level security;
revoke all on public.stream_status from anon, authenticated;
grant select on public.stream_status to anon, authenticated;
grant all on public.stream_status to service_role;
drop policy if exists "Stream status is public" on public.stream_status;
create policy "Stream status is public" on public.stream_status for select to anon, authenticated using (true);

-- When a stream ends, however it ends (End stream, Twitch says offline,
-- channel removed), its status goes too.
create or replace function public.clear_stream_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not new.is_live then
    delete from public.stream_status where profile_id = new.id;
  end if;
  return new;
end;
$$;
drop trigger if exists clear_stream_status on public.profiles;
create trigger clear_stream_status after update of is_live on public.profiles
  for each row when (old.is_live and not new.is_live) execute function public.clear_stream_status();

-- ---------------------------------------------------------------------------
-- One-time codes that tie a "Connect Twitch" round trip to the member who
-- started it. Valid for 10 minutes, used once.
create table if not exists public.oauth_states (
  state text primary key,
  profile_id uuid not null references public.profiles(id) on delete cascade,
  provider text not null,
  created_at timestamptz not null default now(),
  constraint oauth_states_provider check (provider in ('twitch'))
);
alter table public.oauth_states enable row level security;
revoke all on public.oauth_states from anon, authenticated;
grant all on public.oauth_states to service_role;

create or replace function public.create_oauth_state(p_provider text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if me is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  if not (public.has_role(me, 'streamer') or public.has_role(me, 'admin')) then
    raise exception 'Only streamers can connect a channel' using errcode = '42501';
  end if;
  delete from public.oauth_states where profile_id = me or created_at < now() - interval '1 day';
  insert into public.oauth_states (state, profile_id, provider) values (code, me, p_provider);
  return code;
end;
$$;
revoke all on function public.create_oauth_state(text) from public, anon;
grant execute on function public.create_oauth_state(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Worker: finish connecting. The state must have been created by this member
-- in the last 10 minutes. Adds a Twitch link to their channels if they have none.
create or replace function public.twitch_connect(
  p_key text, p_profile_id uuid, p_state text, p_twitch_user_id text, p_login text, p_display_name text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
begin
  if not public.is_worker_key(p_key) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  delete from public.oauth_states
    where state = p_state and profile_id = p_profile_id and provider = 'twitch'
      and created_at > now() - interval '10 minutes';
  get diagnostics used = row_count;
  if used = 0 then
    raise exception 'This link has expired. Press Connect Twitch again.' using errcode = '22023';
  end if;
  if not (public.has_role(p_profile_id, 'streamer') or public.has_role(p_profile_id, 'admin')) then
    raise exception 'Only streamers can connect a channel' using errcode = '42501';
  end if;
  if exists (select 1 from public.twitch_connections c where c.twitch_user_id = p_twitch_user_id and c.profile_id <> p_profile_id) then
    raise exception 'This Twitch account is already connected to another Tavern account' using errcode = '23505';
  end if;
  insert into public.twitch_connections (profile_id, twitch_user_id, login, display_name)
    values (p_profile_id, p_twitch_user_id, lower(p_login), p_display_name)
    on conflict (profile_id) do update set twitch_user_id = excluded.twitch_user_id, login = excluded.login,
      display_name = excluded.display_name, connected_at = now(), subscription_ids = '{}';
  if not exists (select 1 from public.stream_links s where s.profile_id = p_profile_id and s.platform = 'twitch')
     and (select count(*) from public.stream_links s where s.profile_id = p_profile_id) < 8 then
    insert into public.stream_links (profile_id, platform, url, position)
      values (p_profile_id, 'twitch', 'https://www.twitch.tv/' || lower(p_login),
        coalesce((select max(position) + 1 from public.stream_links s where s.profile_id = p_profile_id), 0));
  end if;
end;
$$;

-- Worker: remember the EventSub subscriptions created for a connection.
create or replace function public.twitch_set_subscriptions(p_key text, p_profile_id uuid, p_ids text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_worker_key(p_key) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.twitch_connections set subscription_ids = coalesce(p_ids, '{}') where profile_id = p_profile_id;
end;
$$;

-- Worker: disconnect. Returns the subscription ids so the Worker can delete them at Twitch.
create or replace function public.twitch_disconnect(p_key text, p_profile_id uuid)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  ids text[];
begin
  if not public.is_worker_key(p_key) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  delete from public.twitch_connections where profile_id = p_profile_id returning subscription_ids into ids;
  delete from public.stream_status where profile_id = p_profile_id and platform = 'twitch';
  return coalesce(ids, '{}');
end;
$$;

-- The Twitch link a connected streamer goes live on: their saved Twitch link
-- for that channel, or the channel address.
create or replace function public.twitch_channel_url(p_profile_id uuid, p_login text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select s.url from public.stream_links s
      where s.profile_id = p_profile_id and s.platform = 'twitch'
        and lower(s.url) ~ ('twitch\.tv/' || p_login || '([/?#]|$)')
      order by s.position limit 1),
    'https://www.twitch.tv/' || p_login);
$$;
revoke all on function public.twitch_channel_url(uuid, text) from public, anon, authenticated;

-- Worker: the current state of connected channels from Twitch (EventSub or a
-- refresh). p_streams: [{twitch_user_id, live, title, game, viewers, thumbnail_url, started_at}].
-- A channel that's live goes live on the Tavern; one that isn't, and was live
-- on Twitch here, ends. Returns the members who have just gone live, so the
-- Worker can send their live notifications.
create or replace function public.twitch_sync_streams(p_key text, p_streams jsonb)
returns table (profile_id uuid, stream_url text)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  item jsonb;
  conn public.twitch_connections;
  was_live boolean;
  url text;
begin
  if not public.is_worker_key(p_key) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  for item in select * from jsonb_array_elements(coalesce(p_streams, '[]'::jsonb)) loop
    select * into conn from public.twitch_connections c where c.twitch_user_id = item ->> 'twitch_user_id';
    continue when not found;
    select p.is_live into was_live from public.profiles p where p.id = conn.profile_id;
    if coalesce((item ->> 'live')::boolean, false) then
      url := public.twitch_channel_url(conn.profile_id, conn.login);
      if not was_live then
        update public.profiles set is_live = true, stream_url = url, updated_at = now() where id = conn.profile_id;
        profile_id := conn.profile_id;
        stream_url := url;
        return next;
      end if;
      -- Only describe the stream if it's the Twitch one that's live here.
      if was_live is false or exists (select 1 from public.profiles p where p.id = conn.profile_id and p.stream_url ~* 'twitch\.tv/') then
        insert into public.stream_status as st (profile_id, platform, title, game, viewers, thumbnail_url, started_at, updated_at)
          values (conn.profile_id, 'twitch', left(item ->> 'title', 300), left(item ->> 'game', 200),
            greatest((item ->> 'viewers')::integer, 0),
            case when item ->> 'thumbnail_url' ~ '^https://static-cdn\.jtvnw\.net/' then left(item ->> 'thumbnail_url', 500) end,
            (item ->> 'started_at')::timestamptz, now())
          on conflict on constraint stream_status_pkey do update set platform = 'twitch', title = excluded.title, game = excluded.game,
            viewers = excluded.viewers, thumbnail_url = excluded.thumbnail_url, started_at = excluded.started_at, updated_at = now();
      end if;
    elsif was_live then
      update public.profiles p set is_live = false, updated_at = now()
        where p.id = conn.profile_id and p.stream_url ~* ('twitch\.tv/' || conn.login || '([/?#]|$)');
    end if;
  end loop;
end;
$$;

-- Worker: which channels to ask Twitch about, at most once every 2 minutes.
-- Returns nothing when a refresh happened recently (so many visitors don't
-- all ask Twitch at once).
create table if not exists public.twitch_refreshes (
  id boolean primary key default true check (id),
  refreshed_at timestamptz not null
);
alter table public.twitch_refreshes enable row level security;
revoke all on public.twitch_refreshes from anon, authenticated;

create or replace function public.twitch_refresh_due(p_key text)
returns setof text
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_worker_key(p_key) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.twitch_refreshes as r (id, refreshed_at) values (true, now())
    on conflict (id) do update set refreshed_at = now() where r.refreshed_at < now() - interval '2 minutes';
  if not found then
    return;
  end if;
  return query select c.twitch_user_id from public.twitch_connections c order by c.connected_at limit 100;
end;
$$;

-- ---------------------------------------------------------------------------
-- Live notifications started by the Worker (Twitch said the stream started)
-- rather than by the streamer's own Go live. Same rules: permission, live,
-- daily limit. The bodies of claim_live_push / finish_live_push move into
-- internal functions taking the streamer's id.
create or replace function public.claim_live_push_internal(uid uuid)
returns table (send_id uuid, endpoint text, p256dh text, auth text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  sid uuid;
  n integer;
begin
  if uid is null or not public.may_send_live_push(uid) then
    raise exception 'Live notifications are not open to your account yet' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = uid and p.is_live) then
    raise exception 'Go live before notifying your followers' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  if (select count(*) from public.push_sends s where s.streamer_id = uid and s.sent_at > now() - interval '24 hours') >= public.live_push_daily_limit() then
    raise exception 'You''ve reached today''s limit of % live notifications', public.live_push_daily_limit() using errcode = 'P0001';
  end if;
  select count(*) into n
  from public.tag_follows f join public.push_subscriptions ps on ps.user_id = f.follower_id
  where f.tag_id = uid and f.notify and f.follower_id <> uid;
  if n = 0 then
    return;
  end if;
  insert into public.push_sends (streamer_id, recipients) values (uid, n) returning id into sid;
  return query
    select sid, ps.endpoint, ps.p256dh, ps.auth
    from public.tag_follows f join public.push_subscriptions ps on ps.user_id = f.follower_id
    where f.tag_id = uid and f.notify and f.follower_id <> uid;
end;
$$;

create or replace function public.finish_live_push_internal(uid uuid, p_send_id uuid, p_delivered integer, p_delivered_endpoints text[], p_gone_endpoints text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.push_sends s where s.id = p_send_id and s.streamer_id = uid) then
    raise exception 'Unknown send' using errcode = '42501';
  end if;
  update public.push_sends set delivered = greatest(coalesce(p_delivered, 0), 0) where id = p_send_id;
  update public.push_subscriptions ps set last_success_at = now()
    where ps.endpoint = any(coalesce(p_delivered_endpoints, '{}'))
      and exists (select 1 from public.tag_follows f where f.tag_id = uid and f.follower_id = ps.user_id and f.notify);
  delete from public.push_subscriptions ps
    where ps.endpoint = any(coalesce(p_gone_endpoints, '{}'))
      and exists (select 1 from public.tag_follows f where f.tag_id = uid and f.follower_id = ps.user_id and f.notify);
end;
$$;
revoke all on function public.claim_live_push_internal(uuid), public.finish_live_push_internal(uuid, uuid, integer, text[], text[]) from public, anon, authenticated;

create or replace function public.claim_live_push()
returns table (send_id uuid, endpoint text, p256dh text, auth text)
language sql
security definer
set search_path = ''
as $$
  select * from public.claim_live_push_internal(auth.uid());
$$;

create or replace function public.finish_live_push(p_send_id uuid, p_delivered integer, p_delivered_endpoints text[], p_gone_endpoints text[])
returns void
language sql
security definer
set search_path = ''
as $$
  select public.finish_live_push_internal(auth.uid(), p_send_id, p_delivered, p_delivered_endpoints, p_gone_endpoints);
$$;

create or replace function public.claim_live_push_for(p_key text, p_streamer uuid)
returns table (send_id uuid, endpoint text, p256dh text, auth text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_worker_key(p_key) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query select * from public.claim_live_push_internal(p_streamer);
end;
$$;

create or replace function public.finish_live_push_for(p_key text, p_streamer uuid, p_send_id uuid, p_delivered integer, p_delivered_endpoints text[], p_gone_endpoints text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_worker_key(p_key) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  perform public.finish_live_push_internal(p_streamer, p_send_id, p_delivered, p_delivered_endpoints, p_gone_endpoints);
end;
$$;

-- The Worker calls these with the anonymous key plus its own key.
revoke all on function public.twitch_connect(text, uuid, text, text, text, text), public.twitch_set_subscriptions(text, uuid, text[]),
  public.twitch_disconnect(text, uuid), public.twitch_sync_streams(text, jsonb), public.twitch_refresh_due(text),
  public.claim_live_push_for(text, uuid), public.finish_live_push_for(text, uuid, uuid, integer, text[], text[]) from public;
grant execute on function public.twitch_connect(text, uuid, text, text, text, text), public.twitch_set_subscriptions(text, uuid, text[]),
  public.twitch_disconnect(text, uuid), public.twitch_sync_streams(text, jsonb), public.twitch_refresh_due(text),
  public.claim_live_push_for(text, uuid), public.finish_live_push_for(text, uuid, uuid, integer, text[], text[]) to anon, authenticated;
