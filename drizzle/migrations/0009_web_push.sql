-- Web Push live notifications (stage E4).
--
-- A member turns notifications on for a device with an explicit click; the
-- browser asks for permission and gives us a push subscription (an address at
-- the browser's push service plus encryption keys). When a streamer goes live,
-- followers of their tag who switched notifications on (tag_follows.notify)
-- get "<name> is streaming". Messages are end-to-end encrypted to the device.
--
-- Who may send: administrators only for now. To open sending to Premium
-- streamers later, change may_send_live_push() to check has_entitlement(uid, 'viewer_push').
-- Each streamer can send at most live_push_daily_limit() notifications in 24 hours.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  constraint push_endpoint_shape check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  constraint push_keys_shape check (p256dh ~ '^[A-Za-z0-9_-]{80,100}$' and auth ~ '^[A-Za-z0-9_-]{16,32}$')
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select (id, endpoint, created_at, last_success_at), delete on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;
drop policy if exists "Members see their own devices" on public.push_subscriptions;
create policy "Members see their own devices" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
drop policy if exists "Members remove their own devices" on public.push_subscriptions;
create policy "Members remove their own devices" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

create table if not exists public.push_sends (
  id uuid primary key default gen_random_uuid(),
  streamer_id uuid not null references public.profiles(id) on delete cascade,
  sent_at timestamptz not null default now(),
  recipients integer not null default 0,
  delivered integer
);

create index if not exists push_sends_streamer_idx on public.push_sends (streamer_id, sent_at desc);

alter table public.push_sends enable row level security;
revoke all on public.push_sends from anon, authenticated;
grant select on public.push_sends to authenticated;
grant all on public.push_sends to service_role;
drop policy if exists "Streamers see their own sends" on public.push_sends;
create policy "Streamers see their own sends" on public.push_sends for select to authenticated
  using (streamer_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

create or replace function public.live_push_daily_limit()
returns integer language sql immutable as $$ select 3 $$;

create or replace function public.may_send_live_push(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role(_user_id, 'admin');
$$;

-- Saves this device for the signed-in member. A device that was registered by
-- another account (shared computer) moves to the current one.
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values (auth.uid(), p_endpoint, p_p256dh, p_auth)
    on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now(), last_success_at = null;
end;
$$;

-- Starts a live notification for the signed-in streamer and returns the devices
-- to send it to. Checks permission, that they're live and the daily limit.
create or replace function public.claim_live_push()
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
    raise exception 'Live notifications are not open to your account yet' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = uid and p.is_live) then
    raise exception 'Go live before notifying your followers' using errcode = '22023';
  end if;
  -- Serialise concurrent claims by the same streamer so the limit holds.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));
  if (select count(*) from public.push_sends s where s.streamer_id = uid and s.sent_at > now() - interval '24 hours') >= public.live_push_daily_limit() then
    raise exception 'You''ve reached today''s limit of % live notifications', public.live_push_daily_limit() using errcode = 'P0001';
  end if;

  select count(*) into n
  from public.tag_follows f join public.push_subscriptions ps on ps.user_id = f.follower_id
  where f.tag_id = uid and f.notify and f.follower_id <> uid;
  if n = 0 then
    return; -- nobody to notify; don't use up the limit
  end if;

  insert into public.push_sends (streamer_id, recipients) values (uid, n) returning id into sid;
  return query
    select sid, ps.endpoint, ps.p256dh, ps.auth
    from public.tag_follows f join public.push_subscriptions ps on ps.user_id = f.follower_id
    where f.tag_id = uid and f.notify and f.follower_id <> uid;
end;
$$;

-- Records how a send went and forgets devices the push service says are gone.
create or replace function public.finish_live_push(p_send_id uuid, p_delivered integer, p_delivered_endpoints text[], p_gone_endpoints text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if not exists (select 1 from public.push_sends s where s.id = p_send_id and s.streamer_id = uid) then
    raise exception 'Unknown send' using errcode = '42501';
  end if;
  update public.push_sends set delivered = greatest(coalesce(p_delivered, 0), 0) where id = p_send_id;
  -- Only devices of this streamer's notified followers can be touched.
  update public.push_subscriptions ps set last_success_at = now()
    where ps.endpoint = any(coalesce(p_delivered_endpoints, '{}'))
      and exists (select 1 from public.tag_follows f where f.tag_id = uid and f.follower_id = ps.user_id and f.notify);
  delete from public.push_subscriptions ps
    where ps.endpoint = any(coalesce(p_gone_endpoints, '{}'))
      and exists (select 1 from public.tag_follows f where f.tag_id = uid and f.follower_id = ps.user_id and f.notify);
end;
$$;

-- For the streamer panel.
create or replace function public.my_live_push_status()
returns table (may_send boolean, sent_last_24h integer, daily_limit integer, reachable_devices integer)
language sql
stable
security definer
set search_path = ''
as $$
  select public.may_send_live_push(auth.uid()),
    (select count(*)::integer from public.push_sends s where s.streamer_id = auth.uid() and s.sent_at > now() - interval '24 hours'),
    public.live_push_daily_limit(),
    (select count(*)::integer from public.tag_follows f join public.push_subscriptions ps on ps.user_id = f.follower_id
       where f.tag_id = auth.uid() and f.notify and f.follower_id <> auth.uid());
$$;

revoke all on function public.may_send_live_push(uuid), public.save_push_subscription(text, text, text), public.claim_live_push(),
  public.finish_live_push(uuid, integer, text[], text[]), public.my_live_push_status() from public, anon;
grant execute on function public.save_push_subscription(text, text, text), public.claim_live_push(),
  public.finish_live_push(uuid, integer, text[], text[]), public.my_live_push_status() to authenticated;
grant execute on function public.may_send_live_push(uuid) to authenticated;
