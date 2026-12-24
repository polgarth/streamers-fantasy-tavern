-- Polls. Administrators and moderators ask on behalf of the Tavern (official
-- polls, shown on the home page); streamers and content creators with the
-- 3-month plan or longer ask on their own profile. A poll runs between two
-- dates, takes one or several answers and, if its author allows it, answers
-- members add themselves.
--
-- Results: nobody sees them, not even the author, until the poll ends.
-- Who voted for what: members read only their own votes. In a poll that isn't
-- anonymous, signed-in members can see the voters once it has ended; in an
-- anonymous one no function or policy gives them to anyone.

insert into public.premium_features (feature, min_term_months) values ('polls', 3)
on conflict (feature) do update set min_term_months = excluded.min_term_months;

create table if not exists public.polls (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  question text not null check (char_length(question) between 5 and 200),
  details text check (details is null or char_length(details) <= 500),
  multiple boolean not null default false,
  allow_custom boolean not null default false,
  anonymous boolean not null default false,
  -- Asked by the Tavern team (an administrator or moderator).
  official boolean not null default false,
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  created_at timestamptz not null default now(),
  constraint poll_period_order check (ends_at > starts_at)
);
create index if not exists polls_author_idx on public.polls (author_id, starts_at desc);
create index if not exists polls_ends_idx on public.polls (ends_at desc);

create table if not exists public.poll_options (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.polls(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 100),
  position smallint not null,
  -- Added by a member while voting. Who added it is not recorded.
  custom boolean not null default false,
  unique (poll_id, id)
);
create unique index if not exists poll_options_label_idx on public.poll_options (poll_id, lower(label));

create table if not exists public.poll_votes (
  poll_id uuid not null,
  option_id uuid not null,
  -- auth.users rather than profiles: see the PostgREST note in 0034.
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (option_id, user_id),
  foreign key (poll_id, option_id) references public.poll_options (poll_id, id) on delete cascade
);
create index if not exists poll_votes_poll_idx on public.poll_votes (poll_id, user_id);
create index if not exists poll_votes_user_idx on public.poll_votes (user_id);

alter table public.polls enable row level security;
alter table public.poll_options enable row level security;
alter table public.poll_votes enable row level security;
revoke all on public.polls, public.poll_options, public.poll_votes from anon, authenticated;
grant select on public.polls, public.poll_options to anon, authenticated;
grant delete on public.polls to authenticated;
grant select on public.poll_votes to authenticated;
grant all on public.polls, public.poll_options, public.poll_votes to service_role;

drop policy if exists "Anyone sees polls that have started" on public.polls;
create policy "Anyone sees polls that have started" on public.polls for select
  using ((starts_at <= now() and not public.is_banned(author_id)));
drop policy if exists "Authors and moderators see every poll of theirs" on public.polls;
create policy "Authors and moderators see every poll of theirs" on public.polls for select to authenticated
  using (author_id = auth.uid() or public.is_moderator(auth.uid()));
drop policy if exists "Authors and moderators delete polls" on public.polls;
create policy "Authors and moderators delete polls" on public.polls for delete to authenticated
  using (author_id = auth.uid() or public.is_moderator(auth.uid()));

-- The subquery follows the policies above.
drop policy if exists "Answers are as visible as their poll" on public.poll_options;
create policy "Answers are as visible as their poll" on public.poll_options for select
  using (exists (select 1 from public.polls p where p.id = poll_id));

drop policy if exists "Members read their own votes" on public.poll_votes;
create policy "Members read their own votes" on public.poll_votes for select to authenticated
  using (user_id = auth.uid());

create or replace function public.open_poll_limit()
returns integer language sql immutable set search_path = '' as $$ select 5 $$;

-- Creates a poll with its answers. _starts_at null = now.
create or replace function public.create_poll(
  _question text, _details text, _options text[], _multiple boolean, _allow_custom boolean,
  _anonymous boolean, _starts_at timestamptz, _ends_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  staff boolean;
  starts timestamptz := greatest(coalesce(_starts_at, now()), now());
  labels text[];
  pid uuid;
begin
  if uid is null then
    raise exception 'Sign in to create a poll' using errcode = '42501';
  end if;
  staff := public.is_moderator(uid);
  if not staff and not (public.has_role(uid, 'streamer') and public.has_entitlement(uid, 'polls')) then
    raise exception 'Polls come with the 3-month plan' using errcode = '42501';
  end if;
  if public.is_banned(uid) then
    raise exception 'You can''t create polls while your account is restricted' using errcode = '42501';
  end if;
  if _ends_at is null or _ends_at < starts + interval '5 minutes' then
    raise exception 'A poll lasts at least 5 minutes' using errcode = '23514';
  end if;
  if starts > now() + interval '60 days' or _ends_at > starts + interval '90 days' then
    raise exception 'A poll starts within 60 days and lasts up to 90 days' using errcode = '23514';
  end if;
  select array_agg(l.label order by l.n) into labels
  from (select btrim(regexp_replace(o.label, '\s+', ' ', 'g')) as label, o.n
        from unnest(_options) with ordinality as o(label, n)) l
  where l.label <> '';
  if coalesce(cardinality(labels), 0) not between 2 and 10 then
    raise exception 'Add 2 to 10 answers' using errcode = '23514';
  end if;
  if (select count(distinct lower(l)) from unnest(labels) l) <> cardinality(labels) then
    raise exception 'Each answer can be added once' using errcode = '23514';
  end if;
  if not staff then
    perform pg_advisory_xact_lock(hashtextextended('poll' || uid::text, 0));
    if (select count(*) from public.polls p where p.author_id = uid and p.ends_at > now()) >= public.open_poll_limit() then
      raise exception 'You can have up to % polls open or planned at once', public.open_poll_limit() using errcode = 'P0001';
    end if;
  end if;
  insert into public.polls (author_id, question, details, multiple, allow_custom, anonymous, official, starts_at, ends_at)
    values (uid, btrim(_question), nullif(btrim(_details), ''), coalesce(_multiple, false), coalesce(_allow_custom, false),
            coalesce(_anonymous, false), staff, starts, _ends_at)
    returning id into pid;
  insert into public.poll_options (poll_id, label, position)
    select pid, l.label, l.n from unnest(labels) with ordinality as l(label, n);
  return pid;
end;
$$;

-- Saves the member's whole choice, replacing an earlier one. _custom is an
-- answer of their own; if someone already added the same one, they share it.
create or replace function public.cast_poll_vote(_poll_id uuid, _option_ids uuid[], _custom text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  poll public.polls%rowtype;
  own text := nullif(btrim(regexp_replace(coalesce(_custom, ''), '\s+', ' ', 'g')), '');
  picks uuid[];
  own_id uuid;
begin
  if uid is null then
    raise exception 'Sign in to vote' using errcode = '42501';
  end if;
  if public.is_banned(uid) then
    raise exception 'You can''t vote while your account is restricted' using errcode = '42501';
  end if;
  -- Locks the poll, so votes, new answers and ending it early happen one at a time.
  select * into poll from public.polls where id = _poll_id for update;
  if not found or poll.starts_at > now() or public.is_banned(poll.author_id) then
    raise exception 'This poll isn''t open' using errcode = 'P0002';
  end if;
  -- clock_timestamp(): the lock may have been waited for past the end.
  if poll.ends_at <= clock_timestamp() then
    raise exception 'This poll has ended' using errcode = 'P0001';
  end if;
  select coalesce(array_agg(distinct o), '{}') into picks from unnest(_option_ids) o where o is not null;
  if (select count(*) from public.poll_options o where o.poll_id = poll.id and o.id = any(picks)) <> cardinality(picks) then
    raise exception 'One of these answers was removed. Choose again.' using errcode = '23514';
  end if;
  if own is not null then
    if not poll.allow_custom then
      raise exception 'This poll doesn''t take your own answers' using errcode = '42501';
    end if;
    if char_length(own) > 100 then
      raise exception 'Your answer can have up to 100 characters' using errcode = '23514';
    end if;
    select o.id into own_id from public.poll_options o where o.poll_id = poll.id and lower(o.label) = lower(own);
    if own_id is null then
      if (select count(*) from public.poll_options o where o.poll_id = poll.id) >= 50 then
        raise exception 'This poll already has 50 answers. Pick one of them.' using errcode = 'P0001';
      end if;
      insert into public.poll_options (poll_id, label, position, custom)
        select poll.id, own, max(o.position) + 1, true from public.poll_options o where o.poll_id = poll.id
        returning id into own_id;
    end if;
    if not own_id = any(picks) then
      picks := picks || own_id;
    end if;
  end if;
  if cardinality(picks) = 0 then
    raise exception 'Choose an answer' using errcode = '23514';
  end if;
  if not poll.multiple and cardinality(picks) > 1 then
    raise exception 'Choose one answer' using errcode = '23514';
  end if;
  delete from public.poll_votes v where v.poll_id = poll.id and v.user_id = uid;
  insert into public.poll_votes (poll_id, option_id, user_id) select poll.id, p, uid from unnest(picks) p;
  -- A member's own answer goes away when nobody chooses it any more.
  delete from public.poll_options o
    where o.poll_id = poll.id and o.custom
      and not exists (select 1 from public.poll_votes v where v.option_id = o.id);
end;
$$;

-- Ends a running poll now, so its result can be seen.
create or replace function public.end_poll(_poll_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.polls p set ends_at = clock_timestamp()
    where p.id = _poll_id and p.starts_at < now() and p.ends_at > now()
      and (p.author_id = auth.uid() or public.is_moderator(auth.uid()));
  if not found then
    raise exception 'This poll isn''t yours or isn''t running' using errcode = '42501';
  end if;
end;
$$;

-- Removes an answer a member added, with its votes. The author only while the
-- poll runs (so nobody can tidy up their own result); moderators at any time.
create or replace function public.remove_poll_answer(_option_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.poll_options o using public.polls p
    where o.id = _option_id and p.id = o.poll_id and o.custom
      and ((p.author_id = auth.uid() and p.ends_at > now()) or public.is_moderator(auth.uid()));
  if not found then
    raise exception 'You can''t remove this answer' using errcode = '42501';
  end if;
end;
$$;

-- How many people voted, for polls anyone can see.
create or replace function public.poll_voter_counts(_poll_ids uuid[])
returns table (poll_id uuid, voters integer)
language sql
stable security definer
set search_path = ''
as $$
  select p.id, count(distinct v.user_id)::integer
  from public.polls p left join public.poll_votes v on v.poll_id = p.id
  where p.id = any(_poll_ids[1:200]) and p.starts_at <= now()
  group by p.id;
$$;

-- Votes for each answer, only once the poll has ended.
create or replace function public.poll_results(_poll_ids uuid[])
returns table (option_id uuid, votes integer)
language sql
stable security definer
set search_path = ''
as $$
  select o.id, count(v.user_id)::integer
  from public.polls p
  join public.poll_options o on o.poll_id = p.id
  left join public.poll_votes v on v.option_id = o.id
  where p.id = any(_poll_ids[1:200]) and p.ends_at <= now()
  group by o.id;
$$;

-- Who chose what: ended polls that aren't anonymous, for signed-in members.
create or replace function public.poll_voters(_poll_id uuid)
returns table (option_id uuid, username text, display_name text)
language sql
stable security definer
set search_path = ''
as $$
  select v.option_id, pr.username, pr.display_name
  from public.polls p
  join public.poll_votes v on v.poll_id = p.id
  join public.profiles pr on pr.id = v.user_id
  where p.id = _poll_id and auth.uid() is not null and not p.anonymous and p.ends_at <= now()
  order by v.created_at, pr.username
  limit 2000;
$$;

revoke all on function
  public.create_poll(text, text, text[], boolean, boolean, boolean, timestamptz, timestamptz),
  public.cast_poll_vote(uuid, uuid[], text), public.end_poll(uuid), public.remove_poll_answer(uuid),
  public.poll_voter_counts(uuid[]), public.poll_results(uuid[]), public.poll_voters(uuid)
  from public, anon, authenticated;
grant execute on function
  public.create_poll(text, text, text[], boolean, boolean, boolean, timestamptz, timestamptz),
  public.cast_poll_vote(uuid, uuid[], text), public.end_poll(uuid), public.remove_poll_answer(uuid),
  public.poll_voters(uuid)
  to authenticated;
grant execute on function public.poll_voter_counts(uuid[]), public.poll_results(uuid[]) to anon, authenticated;
