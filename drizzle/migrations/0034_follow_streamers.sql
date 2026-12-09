-- Streamer directory: members follow a streamer, not their tag.
--
-- Until now tag_follows.tag_id pointed at streamer_tags, so only streamers with
-- a tag (a premium feature) could be followed, and only their followers could
-- receive a frame. The column keeps its name but now holds the followed
-- streamer's id. It still equals streamer_tags.profile_id when the streamer has
-- a tag, so showing a tag, frame gifts and follower lists work as before.
-- Deleting a tag no longer removes followers.

alter table public.tag_follows drop constraint if exists tag_follows_tag_id_fkey;
-- auth.users rather than profiles: two FKs from one table to profiles would make
-- PostgREST profile embeds ambiguous.
alter table public.tag_follows add constraint tag_follows_tag_id_fkey
  foreign key (tag_id) references auth.users(id) on delete cascade;
comment on column public.tag_follows.tag_id is 'The followed streamer (equals streamer_tags.profile_id when they have a tag).';

-- Only streamers (and administrators) can be followed, and never yourself.
create or replace function public.check_follow_target()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.tag_id = new.follower_id then
    raise exception 'You can''t follow yourself' using errcode = '23514';
  end if;
  if not (public.has_role(new.tag_id, 'streamer') or public.has_role(new.tag_id, 'admin')) then
    raise exception 'Only streamers can be followed' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.check_follow_target() from public, anon, authenticated;

drop trigger if exists check_follow_target on public.tag_follows;
create trigger check_follow_target before insert on public.tag_follows
  for each row execute function public.check_follow_target();
