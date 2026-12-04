-- Muting, banning, and administrators wearing any frame or title.
--
-- Sanctions:
--   * warning: recorded, nothing else.
--   * mute:    the member reads everything but can't post, comment, reply,
--              vote or like (what "temporary_ban" did until now).
--   * ban:     the account can't sign in; the site shows "You are banned from
--              the community" to them. Also blocks writing, like a mute.
-- Moderators mute or ban members (not staff) for 1–30 days. Administrators
-- sanction anyone, for 1–30 days or for good (no end date). Only
-- administrators lift sanctions.

alter table public.user_sanctions drop constraint if exists ban_has_expiry;
alter table public.user_sanctions drop constraint if exists user_sanctions_kind_check;
update public.user_sanctions set kind = 'mute' where kind = 'temporary_ban';
alter table public.user_sanctions add constraint user_sanctions_kind_check check (kind in ('warning', 'mute', 'ban'));
alter table public.user_sanctions add constraint warning_has_no_end check (kind <> 'warning' or expires_at is null);

-- Writing is blocked by a mute or a ban that hasn't ended (no end date: for good).
create or replace function public.is_banned(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_sanctions
    where user_id = _user_id and kind in ('mute', 'ban') and (expires_at is null or expires_at > now())
  )
$$;

create or replace function public.check_sanction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Server-side jobs and the SQL console (no signed-in member) are trusted.
  if auth.uid() is null then
    return new;
  end if;
  if new.user_id = auth.uid() then
    raise exception 'You cannot sanction your own account' using errcode = '42501';
  end if;
  if (public.has_role(new.user_id, 'admin') or public.has_role(new.user_id, 'moderator'))
     and not public.has_role(auth.uid(), 'admin') then
    raise exception 'Only an administrator can sanction staff' using errcode = '42501';
  end if;
  new.created_at := now();
  if new.kind = 'warning' then
    new.expires_at := null;
  elsif new.expires_at is null then
    if not public.has_role(auth.uid(), 'admin') then
      raise exception 'Only an administrator can mute or ban for good' using errcode = '42501';
    end if;
  elsif new.expires_at < now() + interval '23 hours' or new.expires_at > now() + interval '30 days 1 hour' then
    raise exception 'A mute or ban lasts from 1 to 30 days' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- A ban locks the account: it can't sign in until the ban ends, and signed-in
-- devices are signed out (their current access lasts at most about an hour,
-- during which the site already shows the ban). Lifting a ban unlocks it.
create or replace function public.sync_account_ban()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  member uuid := coalesce(new.user_id, old.user_id);
  locked_until timestamptz;
begin
  select max(coalesce(s.expires_at, timestamptz '2999-12-31')) into locked_until
  from public.user_sanctions s
  where s.user_id = member and s.kind = 'ban' and (s.expires_at is null or s.expires_at > now());
  update auth.users set banned_until = locked_until where id = member;
  if tg_op = 'INSERT' and new.kind = 'ban' then
    delete from auth.sessions where user_id = member;
  end if;
  return null;
end;
$$;
drop trigger if exists sync_account_ban on public.user_sanctions;
create trigger sync_account_ban after insert or delete on public.user_sanctions
  for each row execute function public.sync_account_ban();

-- The signed-in member's own mute or ban, if any (a ban wins over a mute; no
-- end date wins over a date).
create or replace function public.my_restriction()
returns table (kind text, expires_at timestamptz, reason text)
language sql
stable
security definer
set search_path = ''
as $$
  select s.kind, s.expires_at, s.reason
  from public.user_sanctions s
  where s.user_id = auth.uid() and s.kind in ('mute', 'ban') and (s.expires_at is null or s.expires_at > now())
  order by (s.kind = 'ban') desc, s.expires_at desc nulls first
  limit 1;
$$;
revoke all on function public.my_restriction() from public, anon;
grant execute on function public.my_restriction() to authenticated;

-- Administrators can show any title, earned or not.
create or replace function public.check_shown_title()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.shown_title_id is not null and new.shown_title_id is distinct from old.shown_title_id
     and not public.has_role(new.id, 'admin')
     and not exists (select 1 from public.member_titles t where t.user_id = new.id and t.title_id = new.shown_title_id) then
    raise exception 'You can only show a title you have earned' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- Administrators wear any frame: the full version with sparkles is added to
-- their own collection and put on.
create or replace function public.admin_wear_frame(_frame_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  grant_id uuid;
begin
  if not public.has_role(me, 'admin') then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  insert into public.frame_grants (frame_id, user_id, granted_by, kind, effects, seen_at)
  values (_frame_id, me, me, 'own', true, now())
  on conflict (frame_id, user_id) do update set kind = 'own', effects = true
  returning id into grant_id;
  update public.profiles set worn_frame_id = grant_id where id = me;
  return grant_id;
end;
$$;
revoke all on function public.admin_wear_frame(uuid) from public, anon;
grant execute on function public.admin_wear_frame(uuid) to authenticated;
