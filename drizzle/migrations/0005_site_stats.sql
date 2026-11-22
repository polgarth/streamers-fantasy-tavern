-- Site visit statistics for the admin panel.
--
-- The Worker records each page load through record_page_view(). Only daily
-- totals are kept. Visitors are identified by a hash of IP + user agent +
-- a key that changes every day; the Worker never sends the raw IP, and the
-- per-day hashes are deleted after a day, so no one can be followed over time.
-- Day boundaries follow Polish time (Europe/Warsaw).

create table if not exists public.site_stats_daily (
  day date primary key,
  page_views integer not null default 0,
  unique_visitors integer not null default 0,
  bot_views integer not null default 0
);

create table if not exists public.site_stats_bots (
  day date not null,
  bot text not null,
  views integer not null default 0,
  primary key (day, bot)
);

create table if not exists public.site_stats_visitors (
  day date not null,
  visitor_hash text not null,
  primary key (day, visitor_hash)
);

-- Hash of the Worker's ingest key (the key itself is a Worker secret).
create table if not exists public.site_stats_ingest_keys (
  key_hash text primary key,
  created_at timestamptz not null default now()
);

alter table public.site_stats_daily enable row level security;
alter table public.site_stats_bots enable row level security;
alter table public.site_stats_visitors enable row level security;
alter table public.site_stats_ingest_keys enable row level security;
-- No policies: nobody reads or writes these tables directly; only the functions below do.
revoke all on public.site_stats_daily, public.site_stats_bots, public.site_stats_visitors, public.site_stats_ingest_keys from anon, authenticated;

insert into public.site_stats_ingest_keys (key_hash)
values ('bc250dd7bb625d3f6c269e041a7a08c34e085863a3153da0cf62cd9d19bee33c')
on conflict do nothing;

create or replace function public.record_page_view(p_key text, p_visitor_hash text, p_bot text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d date := (now() at time zone 'Europe/Warsaw')::date;
  is_new integer := 0;
begin
  if not exists (select 1 from public.site_stats_ingest_keys k where k.key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex')) then
    raise exception 'Invalid stats key' using errcode = '42501';
  end if;

  if p_bot is not null then
    insert into public.site_stats_daily as s (day, bot_views) values (d, 1)
      on conflict (day) do update set bot_views = s.bot_views + 1;
    insert into public.site_stats_bots as b (day, bot, views) values (d, left(p_bot, 40), 1)
      on conflict (day, bot) do update set views = b.views + 1;
    return;
  end if;

  if p_visitor_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid visitor hash' using errcode = '22023';
  end if;

  insert into public.site_stats_visitors (day, visitor_hash) values (d, p_visitor_hash) on conflict do nothing;
  get diagnostics is_new = row_count;
  insert into public.site_stats_daily as s (day, page_views, unique_visitors) values (d, 1, is_new)
    on conflict (day) do update set page_views = s.page_views + 1, unique_visitors = s.unique_visitors + is_new;

  -- Yesterday's hashes are no longer needed once its unique count is final.
  delete from public.site_stats_visitors where day < d - 1;
end;
$$;

revoke all on function public.record_page_view(text, text, text) from public;
grant execute on function public.record_page_view(text, text, text) to anon, authenticated;

-- Admin-only: one row per day for the last p_days days (today included), zeros for quiet days.
create or replace function public.get_site_stats(p_days integer)
returns table (day date, page_views integer, unique_visitors integer, bot_views integer)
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
    select g.day::date, coalesce(s.page_views, 0), coalesce(s.unique_visitors, 0), coalesce(s.bot_views, 0)
    from generate_series(today - (n - 1), today, interval '1 day') as g(day)
    left join public.site_stats_daily s on s.day = g.day::date
    order by g.day;
end;
$$;

-- Admin-only: which crawlers visited in the last p_days days.
create or replace function public.get_site_bot_stats(p_days integer)
returns table (bot text, views bigint)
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
    select b.bot, sum(b.views)::bigint
    from public.site_stats_bots b
    where b.day > today - n
    group by b.bot
    order by 2 desc, 1;
end;
$$;

revoke all on function public.get_site_stats(integer), public.get_site_bot_stats(integer) from public, anon;
grant execute on function public.get_site_stats(integer), public.get_site_bot_stats(integer) to authenticated;
