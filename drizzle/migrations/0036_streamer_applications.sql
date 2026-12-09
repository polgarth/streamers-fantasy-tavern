-- Streamer applications and administrator notifications.
--
-- Any signed-in member who is not yet a streamer can apply: channel links and a
-- few words about themselves. Administrators get a notification, review the
-- application and approve it (which grants the streamer role) or reject it.
-- Notifications are a general inbox for administrators only; applications are
-- the first thing that writes to it.

create table if not exists public.streamer_applications (
  id uuid primary key default gen_random_uuid(),
  -- auth.users rather than profiles: see the PostgREST note in 0034.
  user_id uuid not null references auth.users(id) on delete cascade,
  links text[] not null,
  about text not null,
  status text not null default 'pending',
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  constraint streamer_applications_status_check check (status in ('pending', 'approved', 'rejected')),
  constraint streamer_applications_links_count check (cardinality(links) between 1 and 5),
  constraint streamer_applications_about_length check (char_length(about) between 50 and 1000)
);
create index if not exists streamer_applications_user_idx on public.streamer_applications (user_id, created_at desc);
-- One open application per member.
create unique index if not exists streamer_applications_one_pending on public.streamer_applications (user_id) where status = 'pending';

alter table public.streamer_applications enable row level security;
grant select, insert on public.streamer_applications to authenticated;
grant all on public.streamer_applications to service_role;

drop policy if exists "Members read their own applications" on public.streamer_applications;
create policy "Members read their own applications" on public.streamer_applications
  for select to authenticated using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

drop policy if exists "Members apply for themselves" on public.streamer_applications;
create policy "Members apply for themselves" on public.streamer_applications
  for insert to authenticated with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null and reviewed_at is null);

-- No update or delete policies: reviews go through review_streamer_application().

-- Checks the database enforces on every new application.
create or replace function public.check_streamer_application()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  link text;
  last_rejected timestamptz;
begin
  if public.has_role(new.user_id, 'streamer') or public.has_role(new.user_id, 'admin') then
    raise exception 'You are already a streamer' using errcode = '23514';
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
revoke all on function public.check_streamer_application() from public, anon, authenticated;

drop trigger if exists check_streamer_application on public.streamer_applications;
create trigger check_streamer_application before insert on public.streamer_applications
  for each row execute function public.check_streamer_application();

-- Administrator inbox.
create table if not exists public.admin_notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  application_id uuid references public.streamer_applications(id) on delete cascade,
  title text not null,
  body text not null default '',
  link text not null default '/admin',
  read_at timestamptz,
  created_at timestamptz not null default now(),
  constraint admin_notifications_kind_check check (kind in ('streamer_application'))
);
create index if not exists admin_notifications_created_idx on public.admin_notifications (created_at desc);

alter table public.admin_notifications enable row level security;

drop policy if exists "Administrators read notifications" on public.admin_notifications;
create policy "Administrators read notifications" on public.admin_notifications
  for select to authenticated using (public.has_role(auth.uid(), 'admin'));

drop policy if exists "Administrators mark notifications" on public.admin_notifications;
create policy "Administrators mark notifications" on public.admin_notifications
  for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "Administrators clear notifications" on public.admin_notifications;
create policy "Administrators clear notifications" on public.admin_notifications
  for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- Rows come from triggers only; administrators may change read_at alone.
grant select, delete on public.admin_notifications to authenticated;
grant update (read_at) on public.admin_notifications to authenticated;
grant all on public.admin_notifications to service_role;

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
  values ('streamer_application', new.id, coalesce(who, 'A member') || ' wants to become a streamer', left(new.about, 140), '/admin#applications');
  return new;
end;
$$;
revoke all on function public.notify_streamer_application() from public, anon, authenticated;

drop trigger if exists notify_streamer_application on public.streamer_applications;
create trigger notify_streamer_application after insert on public.streamer_applications
  for each row execute function public.notify_streamer_application();

-- Approve (grants the streamer role) or reject, in one step.
create or replace function public.review_streamer_application(_application_id uuid, _approve boolean)
returns void
language plpgsql
security definer
set search_path = ''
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
  -- Don't demote a moderator or administrator; anyone else becomes a streamer.
  if _approve and not (public.has_role(app.user_id, 'admin') or public.has_role(app.user_id, 'moderator')) then
    delete from public.user_roles where user_id = app.user_id;
    insert into public.user_roles (user_id, role) values (app.user_id, 'streamer');
  end if;
  update public.admin_notifications set read_at = coalesce(read_at, now()) where application_id = _application_id;
end;
$$;
revoke all on function public.review_streamer_application(uuid, boolean) from public, anon;
grant execute on function public.review_streamer_application(uuid, boolean) to authenticated;
