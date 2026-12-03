-- Avatar frames.
--
-- Only administrators add frames. Each frame has two pictures: the full one,
-- worn by the streamers it is assigned to, and a simpler one, which those
-- streamers give to their most loyal viewers.
--   * Giving frames needs premium_frame (3-month plan or longer). With
--     frame_effects (yearly plan) the frames given also sparkle.
--   * A streamer may have at most 10% of their tag's followers (rounded down,
--     at least 1) wearing their frames at a time. Taking a frame back frees a
--     place. Fewer followers later doesn't take anyone's frame away, it only
--     stops new gifts.
--   * Only followers of the streamer's tag can receive a frame, and not banned members.
--   * Frames never expire: when the streamer's premium ends, the frames already
--     given (and their sparkles) stay. The streamer only stops giving new ones.
--   * Members choose which of their frames to wear, or none.
--
-- Member columns point at auth.users, not public.profiles: a second foreign key
-- to profiles next to one to avatar_frames would make PostgREST see a
-- many-to-many link and refuse the existing author:profiles(...) embeds as
-- ambiguous (see 0012_votes_likes.sql). Deleting the account still removes the
-- rows, because delete_my_account deletes the auth user.

insert into public.premium_features (feature, min_term_months) values ('frame_effects', 12)
on conflict (feature) do update set min_term_months = excluded.min_term_months;

create table if not exists public.avatar_frames (
  id uuid primary key default gen_random_uuid(),
  -- Internal name for administrators; never shown to members.
  name text not null,
  -- Either a path in the avatar-frames bucket or a site path starting with "/".
  full_path text not null,
  simple_path text not null,
  -- Colour of the sparkles, #rrggbb.
  spark_color text not null default '#f0c36a',
  -- Radius of the transparent middle, as a share of the picture's width.
  hole real not null,
  created_at timestamptz not null default now(),
  constraint avatar_frame_name check (char_length(name) between 1 and 40 and name = btrim(name)),
  constraint avatar_frame_color check (spark_color ~ '^#[0-9a-f]{6}$'),
  constraint avatar_frame_hole check (hole between 0.2 and 0.5),
  constraint avatar_frame_paths check (char_length(full_path) between 2 and 200 and char_length(simple_path) between 2 and 200)
);
create unique index if not exists avatar_frames_name_key on public.avatar_frames (lower(name));

-- Which streamers may wear and give each frame. Set by administrators.
create table if not exists public.frame_owners (
  frame_id uuid not null references public.avatar_frames(id) on delete cascade,
  streamer_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (frame_id, streamer_id)
);
create index if not exists frame_owners_streamer_idx on public.frame_owners (streamer_id);

-- Frames members have. kind 'own': the streamer's full frame; 'gift': the
-- simple frame a streamer gave to a viewer.
create table if not exists public.frame_grants (
  id uuid primary key default gen_random_uuid(),
  frame_id uuid not null references public.avatar_frames(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  granted_by uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('own', 'gift')),
  effects boolean not null default false,
  created_at timestamptz not null default now(),
  unique (frame_id, user_id)
);
create index if not exists frame_grants_user_idx on public.frame_grants (user_id);
create index if not exists frame_grants_granted_by_idx on public.frame_grants (granted_by) where kind = 'gift';

alter table public.profiles add column if not exists worn_frame_id uuid references public.frame_grants(id) on delete set null;
create index if not exists profiles_worn_frame_idx on public.profiles (worn_frame_id) where worn_frame_id is not null;

revoke all on public.avatar_frames, public.frame_owners, public.frame_grants from anon, authenticated;
grant select on public.avatar_frames to anon, authenticated;
grant insert, update, delete on public.avatar_frames to authenticated;
grant select, insert, delete on public.frame_owners to authenticated;
grant select on public.frame_grants to anon, authenticated;
grant insert (frame_id, user_id, granted_by, kind), delete on public.frame_grants to authenticated;
grant all on public.avatar_frames, public.frame_owners, public.frame_grants to service_role;
alter table public.avatar_frames enable row level security;
alter table public.frame_owners enable row level security;
alter table public.frame_grants enable row level security;

drop policy if exists "Frames are public" on public.avatar_frames;
create policy "Frames are public" on public.avatar_frames for select to anon, authenticated using (true);
drop policy if exists "Admins manage frames" on public.avatar_frames;
create policy "Admins manage frames" on public.avatar_frames for all to authenticated
  using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

drop policy if exists "Streamers see their frames" on public.frame_owners;
create policy "Streamers see their frames" on public.frame_owners for select to authenticated
  using (streamer_id = auth.uid() or public.has_role(auth.uid(), 'admin'));
drop policy if exists "Admins assign frames" on public.frame_owners;
create policy "Admins assign frames" on public.frame_owners for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
drop policy if exists "Admins unassign frames" on public.frame_owners;
create policy "Admins unassign frames" on public.frame_owners for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

-- Who has which frame is private, except the frame someone is wearing (it is
-- on their avatar anyway).
drop policy if exists "Frames you have, gave or see worn" on public.frame_grants;
create policy "Frames you have, gave or see worn" on public.frame_grants for select to anon, authenticated
  using (
    user_id = auth.uid() or granted_by = auth.uid() or public.has_role(auth.uid(), 'admin')
    or exists (select 1 from public.profiles p where p.worn_frame_id = frame_grants.id)
  );
drop policy if exists "Premium streamers give frames" on public.frame_grants;
create policy "Premium streamers give frames" on public.frame_grants for insert to authenticated
  with check (
    kind = 'gift' and granted_by = auth.uid() and user_id <> auth.uid()
    and public.has_entitlement(auth.uid(), 'premium_frame')
    and exists (select 1 from public.frame_owners o where o.frame_id = frame_grants.frame_id and o.streamer_id = auth.uid())
  );
drop policy if exists "Streamers take back their gifts" on public.frame_grants;
create policy "Streamers take back their gifts" on public.frame_grants for delete to authenticated
  using ((kind = 'gift' and granted_by = auth.uid()) or public.has_role(auth.uid(), 'admin'));

-- How many frames a streamer may have given out at a time.
create or replace function public.frame_gift_limit(_streamer uuid)
returns table (followers integer, gift_limit integer, given integer)
language sql
stable
security definer
set search_path = ''
as $$
  with f as (select count(*)::integer as n from public.tag_follows where tag_id = _streamer)
  select f.n, greatest(1, f.n / 10),
         (select count(*)::integer from public.frame_grants g where g.granted_by = _streamer and g.kind = 'gift')
  from f;
$$;
revoke all on function public.frame_gift_limit(uuid) from public, anon;
grant execute on function public.frame_gift_limit(uuid) to authenticated;

-- Checks every gift: the receiver follows the giver's tag, isn't banned, and
-- the giver is within their limit. Sparkles come from the giver's plan.
create or replace function public.check_frame_gift()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim record;
begin
  if new.kind <> 'gift' then
    return new;
  end if;
  -- One gift at a time per streamer, so two quick clicks can't pass the limit.
  perform pg_advisory_xact_lock(hashtextextended('frame_gift:' || new.granted_by::text, 0));
  if not exists (select 1 from public.tag_follows f where f.follower_id = new.user_id and f.tag_id = new.granted_by) then
    raise exception 'You can only give a frame to someone who follows your tag' using errcode = '23514';
  end if;
  if public.is_banned(new.user_id) then
    raise exception 'This member is banned and can''t receive a frame' using errcode = '23514';
  end if;
  select * into lim from public.frame_gift_limit(new.granted_by);
  if lim.given >= lim.gift_limit then
    raise exception 'You''ve given all % of your frames (10%% of % followers, at least 1). Take one back to give it to someone else.', lim.gift_limit, lim.followers using errcode = '23514';
  end if;
  new.effects := public.has_entitlement(new.granted_by, 'frame_effects');
  new.created_at := now();
  return new;
end;
$$;
drop trigger if exists check_frame_gift on public.frame_grants;
create trigger check_frame_gift before insert on public.frame_grants
  for each row execute function public.check_frame_gift();

-- Assigning a frame to a streamer gives them its full version; unassigning
-- takes that back (an administrator's decision, not an expiry). Gifts stay.
create or replace function public.sync_own_frame()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.frame_grants (frame_id, user_id, granted_by, kind, effects)
    values (new.frame_id, new.streamer_id, new.streamer_id, 'own', public.has_entitlement(new.streamer_id, 'frame_effects'))
    on conflict (frame_id, user_id) do update set kind = 'own', granted_by = excluded.granted_by, effects = public.frame_grants.effects or excluded.effects;
    return new;
  end if;
  delete from public.frame_grants where frame_id = old.frame_id and user_id = old.streamer_id and kind = 'own';
  return old;
end;
$$;
drop trigger if exists sync_own_frame on public.frame_owners;
create trigger sync_own_frame after insert or delete on public.frame_owners
  for each row execute function public.sync_own_frame();

-- A streamer who moves to the yearly plan turns sparkles on for their own frames
-- and every frame they gave. Sparkles are never turned off afterwards.
create or replace function public.sync_my_frame_effects()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed integer := 0;
begin
  if public.has_entitlement(auth.uid(), 'frame_effects') then
    update public.frame_grants set effects = true
    where not effects and (granted_by = auth.uid() or (user_id = auth.uid() and kind = 'own'));
    get diagnostics changed = row_count;
  end if;
  return changed;
end;
$$;
revoke all on function public.sync_my_frame_effects() from public, anon;
grant execute on function public.sync_my_frame_effects() to authenticated;

-- Members can only wear a frame they have.
create or replace function public.check_worn_frame()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.worn_frame_id is not null and new.worn_frame_id is distinct from old.worn_frame_id
     and not exists (select 1 from public.frame_grants g where g.id = new.worn_frame_id and g.user_id = new.id) then
    raise exception 'You can only wear a frame you have' using errcode = '23514';
  end if;
  return new;
end;
$$;
drop trigger if exists check_worn_frame on public.profiles;
create trigger check_worn_frame before update of worn_frame_id on public.profiles
  for each row execute function public.check_worn_frame();

-- Streamer panel: the frames you can give, your limit and who has your gifts.
create or replace function public.my_frame_gifts()
returns table (
  grant_id uuid,
  frame_id uuid,
  username text,
  display_name text,
  avatar_url text,
  role public.app_role,
  is_live boolean,
  given_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.frame_id, p.username, p.display_name, p.avatar_url, p.role, p.is_live, g.created_at
  from public.frame_grants g
  join public.profiles p on p.id = g.user_id
  where g.granted_by = auth.uid() and g.kind = 'gift'
  order by g.created_at desc;
$$;
revoke all on function public.my_frame_gifts() from public, anon;
grant execute on function public.my_frame_gifts() to authenticated;

-- Profile: the frames you have and who gave them.
create or replace function public.my_frames()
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
  received_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select g.id, g.kind, g.effects, f.full_path, f.simple_path, f.spark_color, f.hole,
         case when g.kind = 'gift' then p.username end, case when g.kind = 'gift' then p.display_name end, g.created_at
  from public.frame_grants g
  join public.avatar_frames f on f.id = g.frame_id
  left join public.profiles p on p.id = g.granted_by
  where g.user_id = auth.uid()
  order by g.kind, g.created_at;
$$;
revoke all on function public.my_frames() from public, anon;
grant execute on function public.my_frames() to authenticated;

-- Frame pictures: public to read, only administrators write. WebP, PNG; 1 MB.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatar-frames', 'avatar-frames', true, 1048576, array['image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins read frame files" on storage.objects;
create policy "Admins read frame files" on storage.objects for select to authenticated
  using (bucket_id = 'avatar-frames' and public.has_role(auth.uid(), 'admin'));
drop policy if exists "Admins upload frame files" on storage.objects;
create policy "Admins upload frame files" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatar-frames' and public.has_role(auth.uid(), 'admin'));
drop policy if exists "Admins delete frame files" on storage.objects;
create policy "Admins delete frame files" on storage.objects for delete to authenticated
  using (bucket_id = 'avatar-frames' and public.has_role(auth.uid(), 'admin'));

-- The five first frames ship with the site (public/frames). Both versions use
-- the full picture until the simpler ones are uploaded in the admin panel.
insert into public.avatar_frames (name, full_path, simple_path, spark_color, hole) values
  ('Aelicia', '/frames/aelicia.webp', '/frames/aelicia.webp', '#e45cf0', 0.321),
  ('Dom 1', '/frames/dom-1.webp', '/frames/dom-1.webp', '#f04a3a', 0.36),
  ('Dom 2', '/frames/dom-2.webp', '/frames/dom-2.webp', '#e0507a', 0.333),
  ('Dom 3', '/frames/dom-3.webp', '/frames/dom-3.webp', '#f2c14e', 0.343),
  ('Thor', '/frames/thor.webp', '/frames/thor.webp', '#ff4fd8', 0.37)
on conflict do nothing;
