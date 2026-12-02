-- Streamer tags (stage E3).
--
-- A streamer with the custom_tag entitlement creates one tag: a short name and an
-- optional logo. Members follow any number of tags, choose one to show next to
-- their name, and switch notifications on per streamer (only the preference is
-- stored here; sending comes with Web Push in E4).
-- If the streamer's premium ends the tag stays, but only its name is shown and
-- it can't be edited until they renew.

create table if not exists public.streamer_tags (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  name text not null,
  -- Path inside the tag-logos storage bucket.
  logo_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tag_name_shape check (char_length(name) between 2 and 20 and name = btrim(name) and name !~ '[[:cntrl:]<>]'),
  constraint tag_logo_path check (logo_path is null or logo_path like profile_id::text || '/%')
);

create unique index if not exists streamer_tags_name_key on public.streamer_tags (lower(name));

alter table public.streamer_tags enable row level security;
revoke all on public.streamer_tags from anon, authenticated;
grant select on public.streamer_tags to anon, authenticated;
grant insert (profile_id, name, logo_path), update (name, logo_path, updated_at), delete on public.streamer_tags to authenticated;
grant all on public.streamer_tags to service_role;

drop policy if exists "Tags are public" on public.streamer_tags;
create policy "Tags are public" on public.streamer_tags for select to anon, authenticated using (true);
drop policy if exists "Premium streamers create their tag" on public.streamer_tags;
create policy "Premium streamers create their tag" on public.streamer_tags for insert to authenticated
  with check (profile_id = auth.uid() and public.has_entitlement(auth.uid(), 'custom_tag'));
drop policy if exists "Premium streamers edit their tag" on public.streamer_tags;
create policy "Premium streamers edit their tag" on public.streamer_tags for update to authenticated
  using (profile_id = auth.uid() and public.has_entitlement(auth.uid(), 'custom_tag'))
  with check (profile_id = auth.uid());
drop policy if exists "Streamers delete their tag" on public.streamer_tags;
create policy "Streamers delete their tag" on public.streamer_tags for delete to authenticated using (profile_id = auth.uid());

-- The logo shown for a tag: hidden while the owner has no custom_tag entitlement.
-- Exposed to the API as a computed field: select=name,active_logo
create or replace function public.active_logo(t public.streamer_tags)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case when t.logo_path is not null and public.has_entitlement(t.profile_id, 'custom_tag') then t.logo_path end;
$$;
revoke all on function public.active_logo(public.streamer_tags) from public;
grant execute on function public.active_logo(public.streamer_tags) to anon, authenticated, service_role;

create table if not exists public.tag_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  tag_id uuid not null references public.streamer_tags(profile_id) on delete cascade,
  notify boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (follower_id, tag_id)
);

create index if not exists tag_follows_tag_idx on public.tag_follows (tag_id);

alter table public.tag_follows enable row level security;
revoke all on public.tag_follows from anon, authenticated;
grant select, insert (follower_id, tag_id, notify), update (notify), delete on public.tag_follows to authenticated;
grant all on public.tag_follows to service_role;
drop policy if exists "Members manage the tags they follow" on public.tag_follows;
create policy "Members manage the tags they follow" on public.tag_follows for all to authenticated
  using (follower_id = auth.uid()) with check (follower_id = auth.uid());

-- The tag a member shows next to their name. Must be one they follow.
alter table public.profiles add column if not exists shown_tag_id uuid references public.streamer_tags(profile_id) on delete set null;

create or replace function public.check_shown_tag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.shown_tag_id is not null and new.shown_tag_id is distinct from old.shown_tag_id
     and not exists (select 1 from public.tag_follows f where f.follower_id = new.id and f.tag_id = new.shown_tag_id) then
    raise exception 'Follow this tag before showing it' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists check_shown_tag on public.profiles;
create trigger check_shown_tag before update of shown_tag_id on public.profiles
  for each row execute function public.check_shown_tag();

-- Unfollowing a tag stops showing it.
create or replace function public.clear_shown_tag()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set shown_tag_id = null where id = old.follower_id and shown_tag_id = old.tag_id;
  return old;
end;
$$;

drop trigger if exists clear_shown_tag on public.tag_follows;
create trigger clear_shown_tag after delete on public.tag_follows
  for each row execute function public.clear_shown_tag();

-- The signed-in streamer's follower numbers (who follows stays private).
create or replace function public.my_tag_stats()
returns table (followers integer, notify_on integer)
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer, count(*) filter (where f.notify)::integer
  from public.tag_follows f where f.tag_id = auth.uid();
$$;
revoke all on function public.my_tag_stats() from public, anon;
grant execute on function public.my_tag_stats() to authenticated;

-- Logos: public to read; only the owner writes inside their own folder, and only
-- with custom_tag. File type and size are limited by the bucket; the server also
-- checks the image's real format and dimensions before uploading.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tag-logos', 'tag-logos', true, 262144, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Tag logo owners read their folder" on storage.objects;
create policy "Tag logo owners read their folder" on storage.objects for select to authenticated
  using (bucket_id = 'tag-logos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "Premium streamers upload tag logos" on storage.objects;
create policy "Premium streamers upload tag logos" on storage.objects for insert to authenticated
  with check (bucket_id = 'tag-logos' and (storage.foldername(name))[1] = auth.uid()::text and public.has_entitlement(auth.uid(), 'custom_tag'));
drop policy if exists "Tag logo owners delete their files" on storage.objects;
create policy "Tag logo owners delete their files" on storage.objects for delete to authenticated
  using (bucket_id = 'tag-logos' and (storage.foldername(name))[1] = auth.uid()::text);

notify pgrst, 'reload schema';
