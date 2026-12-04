-- Fixes from the security review of the older code.

-- 1. Sanctions are checked in the database, not only by the site: nobody
--    sanctions themselves, only an administrator sanctions moderators and
--    administrators, a warning has no end date and a ban lasts 1–30 days.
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
  elsif new.expires_at < now() + interval '23 hours' or new.expires_at > now() + interval '30 days 1 hour' then
    raise exception 'A ban lasts from 1 to 30 days' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists check_sanction on public.user_sanctions;
create trigger check_sanction before insert on public.user_sanctions
  for each row execute function public.check_sanction();

-- 2. Nobody becomes an administrator by signing up with a particular email
--    address. Every new account is a member; administrators give roles.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base_name text;
begin
  base_name := left(regexp_replace(split_part(coalesce(new.email, 'traveler'), '@', 1), '[^a-zA-Z0-9_]', '_', 'g'), 20);
  if char_length(base_name) < 3 then base_name := 'traveler'; end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, base_name || '_' || substr(new.id::text, 1, 6), left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), base_name), 50));
  insert into public.user_roles (user_id, role) values (new.id, 'user');
  return new;
end;
$$;

-- 4. Changing a member's role in one step. If the new role can't stream, a
--    live stream ends; otherwise the member would stay on /live and could no
--    longer save their profile.
create or replace function public.set_member_role(_user_id uuid, _role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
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
  if _role not in ('streamer', 'admin') then
    update public.profiles set is_live = false, updated_at = now() where id = _user_id and is_live;
  end if;
end;
$$;
revoke all on function public.set_member_role(uuid, public.app_role) from public, anon;
grant execute on function public.set_member_role(uuid, public.app_role) to authenticated;
