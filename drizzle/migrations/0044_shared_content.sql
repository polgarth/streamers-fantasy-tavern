-- "Share new content": streamers and content creators post a link to a new
-- clip or video (TikTok, YouTube, anything), it appears on their profile and
-- the home page, and followers who rang the bell get a notification.

create table if not exists public.shared_content (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  url text not null check (char_length(url) <= 300 and url ~* '^https://[^\s/$.?#][^\s]*$'),
  platform text not null default 'other' check (char_length(platform) <= 20),
  title text not null check (char_length(btrim(title)) between 1 and 150),
  note text check (note is null or char_length(note) <= 280),
  -- Preview images only from the platforms' own image servers (filled from their oEmbed).
  thumbnail_url text check (
    thumbnail_url is null
    or (char_length(thumbnail_url) <= 1000
        and thumbnail_url ~* '^https://([a-z0-9-]+\.)*(ytimg\.com|tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|ibyteimg\.com)/')
  ),
  created_at timestamptz not null default now()
);
create index if not exists shared_content_profile_idx on public.shared_content (profile_id, created_at desc);
create index if not exists shared_content_created_idx on public.shared_content (created_at desc);

alter table public.shared_content enable row level security;
grant select on public.shared_content to anon, authenticated;
grant insert (profile_id, url, platform, title, note, thumbnail_url), delete on public.shared_content to authenticated;
grant all on public.shared_content to service_role;

drop policy if exists "Anyone sees shared content" on public.shared_content;
create policy "Anyone sees shared content" on public.shared_content
  for select using (not public.is_banned(profile_id));

drop policy if exists "Streamers and creators share content" on public.shared_content;
create policy "Streamers and creators share content" on public.shared_content
  for insert to authenticated
  with check (profile_id = auth.uid() and public.has_role(auth.uid(), 'streamer') and not public.is_banned(auth.uid()));

drop policy if exists "Authors and moderators remove content" on public.shared_content;
create policy "Authors and moderators remove content" on public.shared_content
  for delete to authenticated
  using (profile_id = auth.uid() or public.is_moderator(auth.uid()));

create or replace function public.shared_content_daily_limit()
returns integer language sql immutable set search_path = '' as $$ select 10 $$;

create or replace function public.check_shared_content()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('share' || new.profile_id::text, 0));
  if (select count(*) from public.shared_content c
      where c.profile_id = new.profile_id and c.created_at > now() - interval '24 hours') >= public.shared_content_daily_limit() then
    raise exception 'You can share up to % links a day', public.shared_content_daily_limit() using errcode = 'P0001';
  end if;
  if exists (select 1 from public.shared_content c
             where c.profile_id = new.profile_id and c.url = new.url and c.created_at > now() - interval '30 days') then
    raise exception 'You''ve already shared this link' using errcode = '23505';
  end if;
  new.title := btrim(new.title);
  new.note := nullif(btrim(new.note), '');
  new.created_at := now();
  return new;
end;
$$;
revoke all on function public.check_shared_content() from public, anon, authenticated;
drop trigger if exists check_shared_content on public.shared_content;
create trigger check_shared_content before insert on public.shared_content
  for each row execute function public.check_shared_content();

-- Notifications: push_sends now records what each send was about. Live and
-- new-content notifications have separate daily limits.
alter table public.push_sends add column if not exists kind text not null default 'live' check (kind in ('live', 'content'));
alter table public.push_sends add column if not exists content_id uuid unique references public.shared_content(id) on delete set null;

create or replace function public.content_push_daily_limit()
returns integer language sql immutable set search_path = '' as $$ select 3 $$;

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
  if (select count(*) from public.push_sends s where s.streamer_id = uid and s.kind = 'live' and s.sent_at > now() - interval '24 hours') >= public.live_push_daily_limit() then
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
revoke all on function public.claim_live_push_internal(uuid) from public, anon, authenticated;

-- Called by the author right after sharing. Each shared link notifies once,
-- within 10 minutes of being shared.
create or replace function public.claim_content_push(p_content_id uuid)
returns table (send_id uuid, endpoint text, p256dh text, auth text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  sid uuid;
  n integer;
begin
  if uid is null or not public.may_send_live_push(uid) then
    raise exception 'Notifications are not open to your account yet' using errcode = '42501';
  end if;
  if not exists (select 1 from public.shared_content c
                 where c.id = p_content_id and c.profile_id = uid and c.created_at > now() - interval '10 minutes') then
    raise exception 'Unknown link' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  if exists (select 1 from public.push_sends s where s.content_id = p_content_id) then
    raise exception 'Followers were already notified about this link' using errcode = 'P0001';
  end if;
  if (select count(*) from public.push_sends s where s.streamer_id = uid and s.kind = 'content' and s.sent_at > now() - interval '24 hours') >= public.content_push_daily_limit() then
    raise exception 'You''ve reached today''s limit of % new-content notifications', public.content_push_daily_limit() using errcode = 'P0001';
  end if;
  select count(*) into n
  from public.tag_follows f join public.push_subscriptions ps on ps.user_id = f.follower_id
  where f.tag_id = uid and f.notify and f.follower_id <> uid;
  if n = 0 then
    return;
  end if;
  insert into public.push_sends (streamer_id, recipients, kind, content_id) values (uid, n, 'content', p_content_id) returning id into sid;
  return query
    select sid, ps.endpoint, ps.p256dh, ps.auth
    from public.tag_follows f join public.push_subscriptions ps on ps.user_id = f.follower_id
    where f.tag_id = uid and f.notify and f.follower_id <> uid;
end;
$$;
revoke all on function public.claim_content_push(uuid) from public, anon;
grant execute on function public.claim_content_push(uuid) to authenticated;
