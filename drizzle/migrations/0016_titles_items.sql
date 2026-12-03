-- Titles and "new item" notices.
--
-- Titles are earned automatically: forum titles by threads and replies, blog
-- titles by published blog posts. Only posts visible at the moment are counted,
-- but a title once earned is kept for good, even if posts are removed later.
-- Members collect all titles they reach and choose one to show; it is shown on
-- a flag under their avatar.
--
-- Every collected item (titles here, avatar frames from 0013) has seen_at:
-- empty until the member has looked at it, which drives "You have obtained a
-- new item!" and the red dot.
--
-- member_titles.user_id points at auth.users, not public.profiles: together
-- with the foreign key to titles it would otherwise look like a many-to-many
-- link to PostgREST and break author:profiles(...) embeds (see 0012).

create table if not exists public.titles (
  id text primary key,
  name text not null unique,
  kind text not null check (kind in ('forum', 'blog')),
  threshold integer not null check (threshold > 0),
  unique (kind, threshold)
);

insert into public.titles (id, name, kind, threshold) values
  ('novice_adventurer', 'Novice Adventurer', 'forum', 10),
  ('party_member', 'Party Member', 'forum', 50),
  ('guild_veteran', 'Guild Veteran', 'forum', 100),
  ('crystal_keeper', 'Crystal Keeper', 'forum', 200),
  ('tavern_legend', 'Tavern Legend', 'forum', 500),
  ('bard', 'Bard', 'blog', 3),
  ('storyteller', 'Storyteller', 'blog', 10),
  ('sage', 'Sage', 'blog', 20),
  ('keeper_of_tales', 'Keeper of Tales', 'blog', 40)
on conflict (id) do update set name = excluded.name, kind = excluded.kind, threshold = excluded.threshold;

alter table public.titles enable row level security;
revoke all on public.titles from anon, authenticated;
grant select on public.titles to anon, authenticated;
grant all on public.titles to service_role;
drop policy if exists "Titles are public" on public.titles;
create policy "Titles are public" on public.titles for select to anon, authenticated using (true);

create table if not exists public.member_titles (
  user_id uuid not null references auth.users(id) on delete cascade,
  title_id text not null references public.titles(id) on delete cascade,
  obtained_at timestamptz not null default now(),
  seen_at timestamptz,
  primary key (user_id, title_id)
);

alter table public.member_titles enable row level security;
revoke all on public.member_titles from anon, authenticated;
grant select on public.member_titles to authenticated;
grant all on public.member_titles to service_role;
drop policy if exists "Members read their titles" on public.member_titles;
create policy "Members read their titles" on public.member_titles for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

alter table public.frame_grants add column if not exists seen_at timestamptz;

-- The title shown on the flag under a member's avatar. Must be one they have.
alter table public.profiles add column if not exists shown_title_id text references public.titles(id) on delete set null;

create or replace function public.check_shown_title()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.shown_title_id is not null and new.shown_title_id is distinct from old.shown_title_id
     and not exists (select 1 from public.member_titles t where t.user_id = new.id and t.title_id = new.shown_title_id) then
    raise exception 'You can only show a title you have earned' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists check_shown_title on public.profiles;
create trigger check_shown_title before update of shown_title_id on public.profiles
  for each row execute function public.check_shown_title();

-- How far a member is: visible threads and replies, published blog posts.
create or replace function public.title_progress(_user_id uuid)
returns table (forum_posts integer, blog_posts integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    ((select count(*) from public.threads where author_id = _user_id and status = 'visible')
      + (select count(*) from public.replies where author_id = _user_id and status = 'visible'))::integer,
    (select count(*) from public.posts where author_id = _user_id and status = 'published' and published_at <= now())::integer;
$$;
revoke all on function public.title_progress(uuid) from public, anon, authenticated;

-- Gives every title the member has reached and doesn't have yet. A member
-- showing no title starts showing the first one they earn.
create or replace function public.award_titles(_user_id uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  progress record;
  added integer;
begin
  if _user_id is null then
    return 0;
  end if;
  select * into progress from public.title_progress(_user_id);
  insert into public.member_titles (user_id, title_id)
  select _user_id, t.id from public.titles t
  where (t.kind = 'forum' and t.threshold <= progress.forum_posts) or (t.kind = 'blog' and t.threshold <= progress.blog_posts)
  on conflict do nothing;
  get diagnostics added = row_count;
  if added > 0 then
    update public.profiles p set shown_title_id = (
      select mt.title_id from public.member_titles mt join public.titles t on t.id = mt.title_id
      where mt.user_id = _user_id order by t.threshold desc, mt.obtained_at desc limit 1)
    where p.id = _user_id and p.shown_title_id is null;
  end if;
  return added;
end;
$$;
revoke all on function public.award_titles(uuid) from public, anon, authenticated;

create or replace function public.award_titles_for_author()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.award_titles(new.author_id);
  return new;
end;
$$;
drop trigger if exists award_titles on public.threads;
create trigger award_titles after insert or update of status on public.threads
  for each row execute function public.award_titles_for_author();
drop trigger if exists award_titles on public.replies;
create trigger award_titles after insert or update of status on public.replies
  for each row execute function public.award_titles_for_author();
drop trigger if exists award_titles on public.posts;
create trigger award_titles after insert or update of status, published_at on public.posts
  for each row execute function public.award_titles_for_author();

-- For the signed-in member: catches scheduled blog posts that went live since
-- their last visit, then reports progress.
create or replace function public.my_titles()
returns table (forum_posts integer, blog_posts integer)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.award_titles(auth.uid());
  return query select * from public.title_progress(auth.uid());
end;
$$;
revoke all on function public.my_titles() from public, anon;
grant execute on function public.my_titles() to authenticated;

-- New items the member hasn't looked at yet.
create or replace function public.my_new_items()
returns table (titles integer, frames integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*) from public.member_titles where user_id = auth.uid() and seen_at is null)::integer,
    (select count(*) from public.frame_grants where user_id = auth.uid() and seen_at is null)::integer;
$$;
revoke all on function public.my_new_items() from public, anon;
grant execute on function public.my_new_items() to authenticated;

create or replace function public.mark_my_items_seen(_kind text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if _kind = 'titles' then
    update public.member_titles set seen_at = now() where user_id = auth.uid() and seen_at is null;
  elsif _kind = 'frames' then
    update public.frame_grants set seen_at = now() where user_id = auth.uid() and seen_at is null;
  else
    raise exception 'Unknown kind of item' using errcode = '22023';
  end if;
end;
$$;
revoke all on function public.mark_my_items_seen(text) from public, anon;
grant execute on function public.mark_my_items_seen(text) to authenticated;

-- Each frame can have a flag for titles, drawn to match it: a stretchable
-- picture (left end, middle, right end) the site writes the title on.
alter table public.avatar_frames add column if not exists flag_path text;
alter table public.avatar_frames drop constraint if exists avatar_frame_flag_path;
alter table public.avatar_frames add constraint avatar_frame_flag_path check (flag_path is null or char_length(flag_path) between 2 and 200);

-- my_frames() from 0013, plus whether the frame is new.
drop function if exists public.my_frames();
create function public.my_frames()
returns table (
  grant_id uuid,
  kind text,
  effects boolean,
  full_path text,
  simple_path text,
  spark_color text,
  hole real,
  from_username text,
  from_display_name text,
  received_at timestamptz,
  seen boolean,
  flag_path text
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.kind, g.effects, f.full_path, f.simple_path, f.spark_color, f.hole,
         case when g.kind = 'gift' then p.username end, case when g.kind = 'gift' then p.display_name end, g.created_at,
         g.seen_at is not null, f.flag_path
  from public.frame_grants g
  join public.avatar_frames f on f.id = g.frame_id
  left join public.profiles p on p.id = g.granted_by
  where g.user_id = auth.uid()
  order by g.kind, g.created_at;
$$;
revoke all on function public.my_frames() from public, anon;
grant execute on function public.my_frames() to authenticated;

-- Titles for posts written before titles existed. They arrive as new items.
do $$
declare
  member record;
begin
  for member in select id from public.profiles loop
    perform public.award_titles(member.id);
  end loop;
end;
$$;
