-- Forum threads can be archived: out of the forum lists, the home page, game
-- hubs and the sitemap, still readable at their address, but closed: no new
-- replies or votes. Moderators and administrators archive and restore.
-- Deleting a thread is now for administrators only (and the author, as
-- before); moderators archive or hide instead.
alter table public.threads drop constraint if exists threads_status_check;
alter table public.threads
  add constraint threads_status_check check (status in ('visible', 'hidden', 'archived'));

drop policy if exists "Visible threads are public" on public.threads;
create policy "Visible threads are public" on public.threads
  for select to anon, authenticated
  using (status in ('visible', 'archived'));

drop policy if exists "Authors and staff delete threads" on public.threads;
create policy "Authors and administrators delete threads" on public.threads
  for delete to authenticated
  using (auth.uid() = author_id or public.has_role(auth.uid(), 'admin'));

-- Replies already need a visible thread (or staff). Votes now need one too.
drop policy if exists "Members vote on threads" on public.thread_votes;
create policy "Members vote on threads" on public.thread_votes
  for insert to authenticated
  with check (user_id = auth.uid() and not public.is_banned(auth.uid())
    and exists (select 1 from public.threads t where t.id = thread_id and t.status = 'visible'));
drop policy if exists "Members change thread votes" on public.thread_votes;
create policy "Members change thread votes" on public.thread_votes
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and not public.is_banned(auth.uid())
    and exists (select 1 from public.threads t where t.id = thread_id and t.status = 'visible'));
drop policy if exists "Members vote on replies" on public.reply_votes;
create policy "Members vote on replies" on public.reply_votes
  for insert to authenticated
  with check (user_id = auth.uid() and not public.is_banned(auth.uid())
    and exists (select 1 from public.replies r join public.threads t on t.id = r.thread_id where r.id = reply_id and t.status = 'visible'));
drop policy if exists "Members change reply votes" on public.reply_votes;
create policy "Members change reply votes" on public.reply_votes
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and not public.is_banned(auth.uid())
    and exists (select 1 from public.replies r join public.threads t on t.id = r.thread_id where r.id = reply_id and t.status = 'visible'));

-- Archived threads still count towards forum titles.
create or replace function public.title_progress(_user_id uuid)
returns table (forum_posts integer, blog_posts integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    ((select count(*) from public.threads where author_id = _user_id and status in ('visible', 'archived'))
      + (select count(*) from public.replies where author_id = _user_id and status = 'visible'))::integer,
    (select count(*) from public.posts where author_id = _user_id and status = 'published' and published_at <= now())::integer;
$$;
revoke all on function public.title_progress(uuid) from public, anon, authenticated;
