-- Stream calendar. A streamer keeps a weekly plan in their own time zone plus
-- one-off streams and skipped dates. Everything here is public (it's shown on
-- the streamer's profile and on /live); only the streamer edits their own.
-- Free for every streamer: no entitlement check.

-- The streamer's time zone as an IANA name (e.g. America/New_York), so daylight
-- saving time is handled when the plan is shown in other time zones.
alter table public.profiles add column if not exists timezone text
  check (timezone is null or char_length(timezone) between 1 and 64);

create or replace function public.check_profile_timezone()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.timezone is not null
     and (tg_op = 'INSERT' or new.timezone is distinct from old.timezone)
     and not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown time zone: %', new.timezone using errcode = '22023';
  end if;
  return new;
end;
$$;
drop trigger if exists check_profile_timezone on public.profiles;
create trigger check_profile_timezone before insert or update of timezone on public.profiles
for each row execute procedure public.check_profile_timezone();

create or replace function public.can_stream(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role(_user_id, 'streamer') or public.has_role(_user_id, 'admin');
$$;
revoke all on function public.can_stream(uuid) from public, anon;
grant execute on function public.can_stream(uuid) to authenticated;

-- Weekly plan. weekday is ISO (1 = Monday … 7 = Sunday). Times are wall-clock
-- times in the streamer's time zone; an end at or before the start means the
-- stream runs past midnight.
create table if not exists public.stream_slots (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  weekday smallint not null check (weekday between 1 and 7),
  starts time(0) not null,
  ends time(0) not null check (ends <> starts),
  title text not null default '' check (char_length(title) <= 60),
  created_at timestamptz not null default now()
);
create index if not exists stream_slots_profile_idx on public.stream_slots (profile_id);

-- One-off streams ('extra') and skipped weekly dates ('skipped', pointing at
-- the slot and its original start).
create table if not exists public.stream_events (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'extra' check (kind in ('extra', 'skipped')),
  slot_id uuid references public.stream_slots(id) on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  title text not null default '' check (char_length(title) <= 60),
  created_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at - starts_at <= interval '24 hours'),
  check ((kind = 'skipped') = (slot_id is not null)),
  unique (slot_id, starts_at)
);
create index if not exists stream_events_profile_idx on public.stream_events (profile_id, starts_at);

grant select on public.stream_slots, public.stream_events to anon;
grant select, insert, update, delete on public.stream_slots, public.stream_events to authenticated;
grant all on public.stream_slots, public.stream_events to service_role;
alter table public.stream_slots enable row level security;
alter table public.stream_events enable row level security;

drop policy if exists "Stream slots are public" on public.stream_slots;
create policy "Stream slots are public" on public.stream_slots for select to anon, authenticated using (true);
drop policy if exists "Streamers manage own slots" on public.stream_slots;
create policy "Streamers manage own slots" on public.stream_slots for all to authenticated
  using (auth.uid() = profile_id)
  with check (auth.uid() = profile_id and public.can_stream(auth.uid()));

drop policy if exists "Stream events are public" on public.stream_events;
create policy "Stream events are public" on public.stream_events for select to anon, authenticated using (true);
drop policy if exists "Streamers manage own events" on public.stream_events;
create policy "Streamers manage own events" on public.stream_events for all to authenticated
  using (auth.uid() = profile_id)
  with check (auth.uid() = profile_id and public.can_stream(auth.uid()));

-- Limits and sanity: a time zone must be set first, a skip must belong to the
-- streamer's own slot, new streams can't be in the past or over a year ahead.
create or replace function public.check_stream_calendar()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select timezone from public.profiles where id = new.profile_id) is null then
    raise exception 'Set your time zone before adding streams' using errcode = '22023';
  end if;
  if tg_table_name = 'stream_slots' then
    if tg_op = 'INSERT' and (select count(*) from public.stream_slots where profile_id = new.profile_id) >= 21 then
      raise exception 'A weekly plan can have at most 21 time slots' using errcode = '22023';
    end if;
  else
    if new.kind = 'skipped' and not exists (select 1 from public.stream_slots where id = new.slot_id and profile_id = new.profile_id) then
      raise exception 'That time slot is not yours' using errcode = '42501';
    end if;
    if new.ends_at < now() or new.starts_at > now() + interval '1 year' then
      raise exception 'Streams must be between now and a year from now' using errcode = '22023';
    end if;
    if tg_op = 'INSERT' and (select count(*) from public.stream_events where profile_id = new.profile_id and ends_at > now()) >= 60 then
      raise exception 'You can plan at most 60 upcoming streams and skipped dates' using errcode = '22023';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists check_stream_slot on public.stream_slots;
create trigger check_stream_slot before insert or update on public.stream_slots
for each row execute procedure public.check_stream_calendar();
drop trigger if exists check_stream_event on public.stream_events;
create trigger check_stream_event before insert or update on public.stream_events
for each row execute procedure public.check_stream_calendar();
