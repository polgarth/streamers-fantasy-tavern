-- Forum +/− votes on threads and replies, and hearts (likes) on blog posts.
-- One vote or like per member and item; not on your own content; banned
-- members can't vote. Totals are public; who voted how is private (each
-- member only reads their own votes).
--
-- user_id points at auth.users, not public.profiles: a second foreign key to
-- profiles would turn these tables into many-to-many links between profiles and
-- threads/replies/posts, and PostgREST would then refuse the existing
-- author:profiles(...) embeds as ambiguous. Deleting the account still removes
-- the votes (delete_my_account deletes the auth user).

create table if not exists public.thread_votes (
  thread_id uuid not null references public.threads(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (thread_id, user_id)
);
create index if not exists thread_votes_user_idx on public.thread_votes (user_id);

create table if not exists public.reply_votes (
  reply_id uuid not null references public.replies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (reply_id, user_id)
);
create index if not exists reply_votes_user_idx on public.reply_votes (user_id);

create table if not exists public.post_likes (
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists post_likes_user_idx on public.post_likes (user_id);

revoke all on public.thread_votes, public.reply_votes, public.post_likes from anon;
grant select, insert, update, delete on public.thread_votes, public.reply_votes, public.post_likes to authenticated;
grant all on public.thread_votes, public.reply_votes, public.post_likes to service_role;
alter table public.thread_votes enable row level security;
alter table public.reply_votes enable row level security;
alter table public.post_likes enable row level security;

drop policy if exists "Members read own thread votes" on public.thread_votes;
create policy "Members read own thread votes" on public.thread_votes for select to authenticated using (user_id = auth.uid());
drop policy if exists "Members vote on threads" on public.thread_votes;
create policy "Members vote on threads" on public.thread_votes for insert to authenticated with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
drop policy if exists "Members change thread votes" on public.thread_votes;
create policy "Members change thread votes" on public.thread_votes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
drop policy if exists "Members remove thread votes" on public.thread_votes;
create policy "Members remove thread votes" on public.thread_votes for delete to authenticated using (user_id = auth.uid());

drop policy if exists "Members read own reply votes" on public.reply_votes;
create policy "Members read own reply votes" on public.reply_votes for select to authenticated using (user_id = auth.uid());
drop policy if exists "Members vote on replies" on public.reply_votes;
create policy "Members vote on replies" on public.reply_votes for insert to authenticated with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
drop policy if exists "Members change reply votes" on public.reply_votes;
create policy "Members change reply votes" on public.reply_votes for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
drop policy if exists "Members remove reply votes" on public.reply_votes;
create policy "Members remove reply votes" on public.reply_votes for delete to authenticated using (user_id = auth.uid());

drop policy if exists "Members read own likes" on public.post_likes;
create policy "Members read own likes" on public.post_likes for select to authenticated using (user_id = auth.uid());
drop policy if exists "Members like posts" on public.post_likes;
create policy "Members like posts" on public.post_likes for insert to authenticated with check (user_id = auth.uid() and not public.is_banned(auth.uid()));
drop policy if exists "Members remove likes" on public.post_likes;
create policy "Members remove likes" on public.post_likes for delete to authenticated using (user_id = auth.uid());

-- Only on public content, and never on your own.
create or replace function public.check_vote_target()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_author uuid;
  target_public boolean;
begin
  if tg_table_name = 'thread_votes' then
    select author_id, status = 'visible' into target_author, target_public from public.threads where id = new.thread_id;
  elsif tg_table_name = 'reply_votes' then
    select r.author_id, r.status = 'visible' and t.status = 'visible' into target_author, target_public
    from public.replies r join public.threads t on t.id = r.thread_id where r.id = new.reply_id;
  else
    select author_id, status = 'published' and published_at <= now() into target_author, target_public from public.posts where id = new.post_id;
  end if;
  if not coalesce(target_public, false) then
    raise exception 'This content is not available' using errcode = '42501';
  end if;
  if target_author = new.user_id then
    raise exception 'You can''t vote on your own post' using errcode = '42501';
  end if;
  return new;
end;
$$;
drop trigger if exists check_thread_vote on public.thread_votes;
create trigger check_thread_vote before insert or update on public.thread_votes for each row execute procedure public.check_vote_target();
drop trigger if exists check_reply_vote on public.reply_votes;
create trigger check_reply_vote before insert or update on public.reply_votes for each row execute procedure public.check_vote_target();
drop trigger if exists check_post_like on public.post_likes;
create trigger check_post_like before insert on public.post_likes for each row execute procedure public.check_vote_target();

-- Public totals, embedded by PostgREST as computed fields (score:thread_score etc.).
create or replace function public.thread_score(public.threads)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(value), 0)::integer from public.thread_votes where thread_id = $1.id;
$$;
create or replace function public.reply_score(public.replies)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce(sum(value), 0)::integer from public.reply_votes where reply_id = $1.id;
$$;
create or replace function public.like_count(public.posts)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.post_likes where post_id = $1.id;
$$;
grant execute on function public.thread_score(public.threads), public.reply_score(public.replies), public.like_count(public.posts) to anon, authenticated;
