-- Profile visit statistics for streamers (Premium feature "profile_stats").
--
-- Each time someone opens a streamer's profile, the server calls
-- record_profile_view() with the same anonymous daily visitor hash as the site
-- statistics (0005): IP + browser + a secret key, changing every day; the raw IP
-- is never sent. Bots and the profile's owner are not counted. One visitor adds
-- at most 10 views per profile per day, so refreshing can't inflate the numbers.
-- Data is always collected; reading it needs the profile_stats entitlement
-- (or the administrator role).

create table if not exists public.profile_stats_daily (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  views integer not null default 0,
  unique_visitors integer not null default 0,
  primary key (profile_id, day)
);

-- Per-day hashes, deleted once the day's unique count is final.
create table if not exists public.profile_stats_visitors (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  day date not null,
  visitor_hash text not null,
  views smallint not null default 1,
  primary key (profile_id, day, visitor_hash)
);

create index if not exists profile_stats_daily_day_idx on public.profile_stats_daily (day);

alter table public.profile_stats_daily enable row level security;
alter table public.profile_stats_visitors enable row level security;
-- No policies: only the functions below touch these tables.
revoke all on public.profile_stats_daily, public.profile_stats_visitors from anon, authenticated;
grant all on public.profile_stats_daily, public.profile_stats_visitors to service_role;

create or replace function public.record_profile_view(p_key text, p_username text, p_visitor_hash text)
returns void
language plpgsql
security definer
set search_path = ''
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
  -- Only streamer profiles are counted, and never the owner looking at their own.
  if pid is null or pid = auth.uid()
     or not exists (select 1 from public.user_roles r where r.user_id = pid and r.role in ('streamer', 'admin')) then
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

revoke all on function public.record_profile_view(text, text, text) from public;
grant execute on function public.record_profile_view(text, text, text) to anon, authenticated;

-- One row per day for the last p_days days (today included), zeros for quiet days.
-- The owner needs the profile_stats entitlement; administrators can read any profile.
create or replace function public.get_profile_stats(p_profile_id uuid, p_days integer)
returns table (day date, views integer, unique_visitors integer)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Warsaw')::date;
  n integer := least(greatest(coalesce(p_days, 30), 1), 366);
begin
  if not (
    public.has_role(auth.uid(), 'admin')
    or (p_profile_id = auth.uid() and public.has_entitlement(auth.uid(), 'profile_stats'))
  ) then
    raise exception 'Profile statistics are a Premium feature' using errcode = '42501';
  end if;
  return query
    select g.day::date, coalesce(s.views, 0), coalesce(s.unique_visitors, 0)
    from generate_series(today - (n - 1), today, interval '1 day') as g(day)
    left join public.profile_stats_daily s on s.profile_id = p_profile_id and s.day = g.day::date
    order by g.day;
end;
$$;

-- Administrators: profiles ranked by views over the last p_days days.
create or replace function public.get_profile_stats_ranking(p_days integer)
returns table (profile_id uuid, username text, display_name text, views bigint, unique_visitors bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Warsaw')::date;
  n integer := least(greatest(coalesce(p_days, 30), 1), 366);
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Administrators only' using errcode = '42501';
  end if;
  return query
    select p.id, p.username, p.display_name, sum(s.views)::bigint, sum(s.unique_visitors)::bigint
    from public.profile_stats_daily s
    join public.profiles p on p.id = s.profile_id
    where s.day > today - n
    group by p.id
    order by 4 desc, 3
    limit 50;
end;
$$;

-- A member's own daily totals, for "Download my data" (no entitlement needed: it's their data).
create or replace function public.my_profile_stats()
returns table (day date, views integer, unique_visitors integer)
language sql
stable
security definer
set search_path = ''
as $$
  select s.day, s.views, s.unique_visitors from public.profile_stats_daily s
  where s.profile_id = auth.uid() order by s.day;
$$;

revoke all on function public.get_profile_stats(uuid, integer), public.get_profile_stats_ranking(integer), public.my_profile_stats() from public, anon;
grant execute on function public.get_profile_stats(uuid, integer), public.get_profile_stats_ranking(integer), public.my_profile_stats() to authenticated;
