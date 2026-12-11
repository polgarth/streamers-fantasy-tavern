-- Content creators get everything a streamer has: the panel, blog, frames,
-- followers, live notifications and Twitch. Every rule in the database asks
-- has_role(x, 'streamer'), so has_role now counts a content creator as a
-- streamer. Only the public rank (badge) differs.

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  -- Asking for 'streamer' also matches 'creator': same permissions, different rank.
  select exists (
    select 1 from public.user_roles
    where user_id = _user_id and (role = _role or (_role = 'streamer' and role = 'creator'))
  )
$$;

create or replace function public.highest_role(_user_id uuid)
returns public.app_role
language sql
stable security definer
set search_path to ''
as $$
  select coalesce(
    (select r.role from public.user_roles r where r.user_id = _user_id
     order by case r.role when 'admin' then 4 when 'moderator' then 3 when 'streamer' then 2 when 'creator' then 2 else 1 end desc
     limit 1),
    'user'::public.app_role
  );
$$;

create or replace function public.record_profile_view(p_key text, p_username text, p_visitor_hash text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  d date := (now() at time zone 'Europe/Warsaw')::date;
  pid uuid;
  seen smallint;
begin
  if not exists (select 1 from public.site_stats_ingest_keys k where k.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')) then
    raise exception 'Invalid stats key' using errcode = '42501';
  end if;
  if p_visitor_hash is null or p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid visitor hash' using errcode = '22023';
  end if;

  select p.id into pid from public.profiles p where p.username = p_username;
  -- Only streamer and creator profiles are counted, and never the owner looking at their own.
  if pid is null or pid = auth.uid()
     or not exists (select 1 from public.user_roles r where r.user_id = pid and r.role in ('streamer', 'creator', 'admin')) then
    return;
  end if;

  insert into public.profile_stats_visitors as v (profile_id, day, visitor_hash) values (pid, d, p_visitor_hash)
    on conflict (profile_id, day, visitor_hash) do update set views = v.views + 1 where v.views < 10
    returning v.views into seen;
  if seen is null then
    return; -- this visitor already reached today's limit
  end if;

  insert into public.profile_stats_daily as s (profile_id, day, views, unique_visitors) values (pid, d, 1, 1)
    on conflict (profile_id, day) do update
      set views = s.views + 1, unique_visitors = s.unique_visitors + case when seen = 1 then 1 else 0 end;

  delete from public.profile_stats_visitors where day < d - 1;
end;
$$;

create or replace function public.set_member_role(_user_id uuid, _role public.app_role)
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  if _user_id = auth.uid() and _role <> 'admin' then
    raise exception 'Keep your own administrator role while managing users' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles where id = _user_id) then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  delete from public.user_roles where user_id = _user_id;
  insert into public.user_roles (user_id, role) values (_user_id, _role);
  if _role not in ('streamer', 'creator', 'admin') then
    update public.profiles set is_live = false, updated_at = now() where id = _user_id and is_live;
  end if;
end;
$$;

create or replace function public.featured(public.profiles)
returns boolean
language sql
stable security definer
set search_path to ''
as $$
  select $1.role in ('streamer', 'creator')
     and not public.has_role($1.id, 'admin')
     and not public.is_banned($1.id)
     and public.has_entitlement($1.id, 'featured_streamer');
$$;

create or replace function public.check_follow_target()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
begin
  if new.tag_id = new.follower_id then
    raise exception 'You can''t follow yourself' using errcode = '23514';
  end if;
  if not (public.has_role(new.tag_id, 'streamer') or public.has_role(new.tag_id, 'admin')) then
    raise exception 'Only streamers and content creators can be followed' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Applications say which rank the member asks for.
alter table public.streamer_applications
  add column if not exists kind text not null default 'streamer'
  check (kind in ('streamer', 'creator'));

create or replace function public.check_streamer_application()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  link text;
  last_rejected timestamptz;
begin
  if public.has_role(new.user_id, 'streamer') or public.has_role(new.user_id, 'admin') then
    raise exception 'You already have the Streamer or Content creator rank' using errcode = '23514';
  end if;
  if public.is_banned(new.user_id) then
    raise exception 'You can''t apply while your account is restricted' using errcode = '23514';
  end if;
  if exists (select 1 from public.streamer_applications where user_id = new.user_id and status = 'pending') then
    raise exception 'Your application is already waiting for review' using errcode = '23514';
  end if;
  select max(reviewed_at) into last_rejected from public.streamer_applications where user_id = new.user_id and status = 'rejected';
  if last_rejected is not null and last_rejected > now() - interval '7 days' then
    raise exception 'You can apply again 7 days after a rejection' using errcode = '23514';
  end if;
  foreach link in array new.links loop
    if link is null or char_length(link) > 300 or link !~* '^https?://[^\s/$.?#][^\s]*$' then
      raise exception 'Each channel link must be a full web address starting with https://' using errcode = '23514';
    end if;
  end loop;
  new.about := btrim(new.about);
  if char_length(new.about) < 50 then
    raise exception 'Tell us a little more about yourself (at least 50 characters)' using errcode = '23514';
  end if;
  new.status := 'pending';
  new.reviewed_by := null;
  new.reviewed_at := null;
  new.created_at := now();
  return new;
end;
$$;

create or replace function public.notify_streamer_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  who text;
begin
  select coalesce(display_name, username, 'A member') into who from public.profiles where id = new.user_id;
  insert into public.admin_notifications (kind, application_id, title, body, link)
  values ('streamer_application', new.id,
    coalesce(who, 'A member') || case when new.kind = 'creator' then ' wants to become a content creator' else ' wants to become a streamer' end,
    left(new.about, 140), '/admin#applications');
  return new;
end;
$$;
revoke all on function public.notify_streamer_application() from public, anon, authenticated;

create or replace function public.review_streamer_application(_application_id uuid, _approve boolean)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  app public.streamer_applications%rowtype;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select * into app from public.streamer_applications where id = _application_id for update;
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if app.status <> 'pending' then
    raise exception 'This application has already been reviewed' using errcode = '23514';
  end if;
  update public.streamer_applications
    set status = case when _approve then 'approved' else 'rejected' end, reviewed_by = auth.uid(), reviewed_at = now()
    where id = _application_id;
  -- Don't demote a moderator or administrator; anyone else gets the rank they asked for.
  if _approve and not (public.has_role(app.user_id, 'admin') or public.has_role(app.user_id, 'moderator')) then
    delete from public.user_roles where user_id = app.user_id;
    insert into public.user_roles (user_id, role) values (app.user_id, app.kind::public.app_role);
  end if;
  update public.admin_notifications set read_at = coalesce(read_at, now()) where application_id = _application_id;
end;
$$;
