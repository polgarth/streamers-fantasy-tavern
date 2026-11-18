create type public.app_role as enum ('user', 'streamer', 'moderator', 'admin');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  display_name text not null,
  bio text not null default '',
  avatar_url text,
  stream_url text,
  is_live boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint username_format check (username ~ '^[a-zA-Z0-9_]{3,30}$'),
  constraint display_name_length check (char_length(display_name) between 2 and 50),
  constraint bio_length check (char_length(bio) <= 500)
);
grant select on public.profiles to anon;
grant select, insert, update on public.profiles to authenticated;
grant all on public.profiles to service_role;
alter table public.profiles enable row level security;

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  created_at timestamptz not null default now(),
  unique (user_id, role)
);
grant select, insert, delete on public.user_roles to authenticated;
grant all on public.user_roles to service_role;
alter table public.user_roles enable row level security;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_roles where user_id = _user_id and role = _role)
$$;

create or replace function public.is_moderator(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role(_user_id, 'moderator') or public.has_role(_user_id, 'admin')
$$;

create table public.user_sanctions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  moderator_id uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('warning', 'temporary_ban')),
  reason text not null,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  constraint ban_has_expiry check ((kind = 'temporary_ban' and expires_at is not null) or kind = 'warning')
);
grant select, insert, delete on public.user_sanctions to authenticated;
grant all on public.user_sanctions to service_role;
alter table public.user_sanctions enable row level security;

create or replace function public.is_banned(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.user_sanctions where user_id = _user_id and kind = 'temporary_ban' and expires_at > now())
$$;

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  description text not null default '',
  kind text not null check (kind in ('blog', 'forum')),
  position integer not null default 0,
  created_at timestamptz not null default now()
);
grant select on public.categories to anon;
grant select, insert, update, delete on public.categories to authenticated;
grant all on public.categories to service_role;
alter table public.categories enable row level security;

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid references public.profiles(id) on delete set null,
  category_id uuid references public.categories(id) on delete set null,
  title text not null,
  slug text not null unique,
  excerpt text not null default '',
  content text not null,
  cover_image_url text,
  status text not null default 'draft' check (status in ('draft', 'published', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.posts to anon;
grant select, insert, update, delete on public.posts to authenticated;
grant all on public.posts to service_role;
alter table public.posts enable row level security;

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 3000),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.comments to anon;
grant select, insert, update, delete on public.comments to authenticated;
grant all on public.comments to service_role;
alter table public.comments enable row level security;

create table public.threads (
  id uuid primary key default gen_random_uuid(),
  category_id uuid references public.categories(id) on delete set null,
  author_id uuid references public.profiles(id) on delete set null,
  title text not null,
  slug text not null unique,
  body text not null,
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  is_pinned boolean not null default false,
  is_locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.threads to anon;
grant select, insert, update, delete on public.threads to authenticated;
grant all on public.threads to service_role;
alter table public.threads enable row level security;

create table public.replies (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.threads(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  content text not null check (char_length(content) between 1 and 5000),
  status text not null default 'visible' check (status in ('visible', 'hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
grant select on public.replies to anon;
grant select, insert, update, delete on public.replies to authenticated;
grant all on public.replies to service_role;
alter table public.replies enable row level security;

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  target_type text not null check (target_type in ('post', 'comment', 'thread', 'reply')),
  target_id uuid not null,
  reason text not null,
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  resolved_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
grant select, insert, update on public.reports to authenticated;
grant all on public.reports to service_role;
alter table public.reports enable row level security;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base_name text;
begin
  base_name := left(regexp_replace(split_part(coalesce(new.email, 'traveler'), '@', 1), '[^a-zA-Z0-9_]', '_', 'g'), 20);
  if char_length(base_name) < 3 then base_name := 'traveler'; end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, base_name || '_' || substr(new.id::text, 1, 6), left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''), base_name), 50));
  if lower(new.email) = 'polgarth@gmail.com' then
    insert into public.user_roles (user_id, role) values (new.id, 'admin');
  else
    insert into public.user_roles (user_id, role) values (new.id, 'user');
  end if;
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
for each row execute procedure public.handle_new_user();

create or replace function public.protect_thread_moderation_fields()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not public.is_moderator(auth.uid()) then
    new.is_pinned := old.is_pinned;
    new.is_locked := old.is_locked;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger protect_thread_fields before update on public.threads
for each row execute procedure public.protect_thread_moderation_fields();

create policy "Public profiles are visible" on public.profiles for select to anon, authenticated using (true);
create policy "Users update their profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id and (not is_live or public.has_role(auth.uid(), 'streamer') or public.has_role(auth.uid(), 'admin')));
create policy "Admins update profiles" on public.profiles for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));

create policy "Users read own roles" on public.user_roles for select to authenticated using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));
create policy "Admins assign roles" on public.user_roles for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins remove roles" on public.user_roles for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

create policy "Users read own sanctions" on public.user_sanctions for select to authenticated using (auth.uid() = user_id or public.is_moderator(auth.uid()));
create policy "Moderators issue sanctions" on public.user_sanctions for insert to authenticated with check (public.is_moderator(auth.uid()) and moderator_id = auth.uid());
create policy "Admins remove sanctions" on public.user_sanctions for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

create policy "Anyone reads categories" on public.categories for select to anon, authenticated using (true);
create policy "Admins create categories" on public.categories for insert to authenticated with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins update categories" on public.categories for update to authenticated using (public.has_role(auth.uid(), 'admin')) with check (public.has_role(auth.uid(), 'admin'));
create policy "Admins delete categories" on public.categories for delete to authenticated using (public.has_role(auth.uid(), 'admin'));

create policy "Published posts are public" on public.posts for select to anon, authenticated using (status = 'published');
create policy "Authors read own posts" on public.posts for select to authenticated using (auth.uid() = author_id);
create policy "Staff read all posts" on public.posts for select to authenticated using (public.is_moderator(auth.uid()));
create policy "Streamers create posts" on public.posts for insert to authenticated with check (auth.uid() = author_id and (public.has_role(auth.uid(), 'streamer') or public.has_role(auth.uid(), 'admin')) and not public.is_banned(auth.uid()));
create policy "Authors update own posts" on public.posts for update to authenticated using (auth.uid() = author_id and (public.has_role(auth.uid(), 'streamer') or public.has_role(auth.uid(), 'admin'))) with check (auth.uid() = author_id and not public.is_banned(auth.uid()));
create policy "Staff update posts" on public.posts for update to authenticated using (public.is_moderator(auth.uid())) with check (public.is_moderator(auth.uid()));
create policy "Authors and staff delete posts" on public.posts for delete to authenticated using ((auth.uid() = author_id and public.has_role(auth.uid(), 'streamer')) or public.is_moderator(auth.uid()));

create policy "Visible comments are public" on public.comments for select to anon, authenticated using (status = 'visible');
create policy "Authors read own comments" on public.comments for select to authenticated using (auth.uid() = author_id);
create policy "Staff read all comments" on public.comments for select to authenticated using (public.is_moderator(auth.uid()));
create policy "Users comment on published posts" on public.comments for insert to authenticated with check (auth.uid() = author_id and not public.is_banned(auth.uid()) and exists (select 1 from public.posts p where p.id = post_id and (p.status = 'published' or public.is_moderator(auth.uid()))));
create policy "Authors edit own comments" on public.comments for update to authenticated using (auth.uid() = author_id) with check (auth.uid() = author_id and not public.is_banned(auth.uid()));
create policy "Staff edit comments" on public.comments for update to authenticated using (public.is_moderator(auth.uid())) with check (public.is_moderator(auth.uid()));
create policy "Authors and staff delete comments" on public.comments for delete to authenticated using (auth.uid() = author_id or public.is_moderator(auth.uid()));

create policy "Visible threads are public" on public.threads for select to anon, authenticated using (status = 'visible');
create policy "Authors read own threads" on public.threads for select to authenticated using (auth.uid() = author_id);
create policy "Staff read all threads" on public.threads for select to authenticated using (public.is_moderator(auth.uid()));
create policy "Users create threads" on public.threads for insert to authenticated with check (auth.uid() = author_id and not public.is_banned(auth.uid()));
create policy "Authors update own threads" on public.threads for update to authenticated using (auth.uid() = author_id and not is_locked) with check (auth.uid() = author_id and not public.is_banned(auth.uid()));
create policy "Staff update threads" on public.threads for update to authenticated using (public.is_moderator(auth.uid())) with check (public.is_moderator(auth.uid()));
create policy "Authors and staff delete threads" on public.threads for delete to authenticated using (auth.uid() = author_id or public.is_moderator(auth.uid()));

create policy "Visible replies are public" on public.replies for select to anon, authenticated using (status = 'visible');
create policy "Authors read own replies" on public.replies for select to authenticated using (auth.uid() = author_id);
create policy "Staff read all replies" on public.replies for select to authenticated using (public.is_moderator(auth.uid()));
create policy "Users reply to open threads" on public.replies for insert to authenticated with check (auth.uid() = author_id and not public.is_banned(auth.uid()) and exists (select 1 from public.threads t where t.id = thread_id and (t.status = 'visible' or public.is_moderator(auth.uid())) and (not t.is_locked or public.is_moderator(auth.uid()))));
create policy "Authors edit own replies" on public.replies for update to authenticated using (auth.uid() = author_id) with check (auth.uid() = author_id and not public.is_banned(auth.uid()));
create policy "Staff edit replies" on public.replies for update to authenticated using (public.is_moderator(auth.uid())) with check (public.is_moderator(auth.uid()));
create policy "Authors and staff delete replies" on public.replies for delete to authenticated using (auth.uid() = author_id or public.is_moderator(auth.uid()));

create policy "Reporters and staff read reports" on public.reports for select to authenticated using (auth.uid() = reporter_id or public.is_moderator(auth.uid()));
create policy "Users create reports" on public.reports for insert to authenticated with check (auth.uid() = reporter_id);
create policy "Staff resolve reports" on public.reports for update to authenticated using (public.is_moderator(auth.uid())) with check (public.is_moderator(auth.uid()));

insert into public.categories (id, name, slug, description, kind, position) values
  ('10000000-0000-4000-8000-000000000001', 'Final Fantasy', 'final-fantasy', 'Crystals, classics and new adventures across every era.', 'blog', 1),
  ('10000000-0000-4000-8000-000000000002', 'The Legend of Zelda', 'zelda', 'Open fields, ancient puzzles and timeless legends.', 'blog', 2),
  ('10000000-0000-4000-8000-000000000003', 'Fantasy Realms', 'fantasy-realms', 'Dragons, dungeon crawls and other worlds worth getting lost in.', 'blog', 3),
  ('20000000-0000-4000-8000-000000000001', 'Adventurer''s Tavern', 'adventurers-tavern', 'Introduce yourself and talk about anything fantasy.', 'forum', 1),
  ('20000000-0000-4000-8000-000000000002', 'Party Finder', 'party-finder', 'Find co-op partners, raid groups and fellow streamers.', 'forum', 2),
  ('20000000-0000-4000-8000-000000000003', 'Guides & Lore', 'guides-lore', 'Share hard-won knowledge, theories and walkthroughs.', 'forum', 3),
  ('20000000-0000-4000-8000-000000000004', 'Streamer Showcase', 'streamer-showcase', 'Share your channel, clips and upcoming broadcasts.', 'forum', 4);

insert into public.posts (id, author_id, category_id, title, slug, excerpt, content, cover_image_url, status, created_at, updated_at) values
  ('30000000-0000-4000-8000-000000000001', null, '10000000-0000-4000-8000-000000000001', 'Why the Crystal Legacy Still Shines', 'why-the-crystal-legacy-still-shines', 'A journey through the worlds, jobs and stories that made a generation fall in love with Final Fantasy.', 'Some adventures never really leave us. Long after the credits roll, we remember the first crystal we restored, the party member who surprised us, and the music that made an ordinary save point feel like home.

The enduring magic of Final Fantasy is its willingness to reinvent itself. Each world has its own rules, but the heart stays familiar: a unlikely group of people choosing hope when the odds say otherwise.

For streamers, that variety is a gift. A first-time playthrough can become a shared act of discovery, while a returning veteran can turn every boss fight into a masterclass. The best communities make room for both.

Tell us in the comments: which world would you return to first, and who would you bring along?', 'crystal-legacy', 'published', '2026-11-17 18:00:00+00', '2026-11-17 18:00:00+00'),
  ('30000000-0000-4000-8000-000000000002', null, '10000000-0000-4000-8000-000000000002', 'Getting Lost Is the Real Adventure', 'getting-lost-is-the-real-adventure', 'The best detours in Hyrule are rarely marked on the map. Here is why wandering still matters.', 'The marker can wait. Beyond the next hill there might be a hidden shrine, a strange traveler, or simply a view worth stopping for.

Open-world adventures are at their best when curiosity sets the route. That tiny detour often becomes the story you tell later, not the objective you crossed off a list.

When streaming an exploration game, leave room for those unscripted moments. Let chat vote on a distant landmark. Try the unusual solution. Get gloriously lost together.

What is your favorite accidental discovery in Hyrule?', 'wild-realms', 'published', '2026-11-16 16:30:00+00', '2026-11-16 16:30:00+00'),
  ('30000000-0000-4000-8000-000000000003', null, '10000000-0000-4000-8000-000000000003', 'Building the Perfect Dragon Hunt', 'building-the-perfect-dragon-hunt', 'From party roles to dramatic reveals, a practical guide to making your next fantasy stream unforgettable.', 'A memorable dragon hunt begins long before the wings appear over the fortress. Give your party a reason to care, a plan that can fall apart, and just enough preparation to make victory feel earned.

Start with clear roles. Who scouts, who protects, and who insists on rushing in? Then add one complication: a broken bridge, a frightened village, or a storm that grounds the dragon only briefly.

For a streamed session, think in scenes rather than encounters. A quiet campfire gives viewers time to meet the characters. The first distant roar changes the temperature. The final approach deserves patience.

Share your best dragon-hunting setup with the party in our forum.', 'dragon-hunt', 'published', '2026-11-15 14:00:00+00', '2026-11-15 14:00:00+00');

insert into public.threads (id, category_id, author_id, title, slug, body, is_pinned, created_at, updated_at) values
  ('40000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', null, 'Welcome to the Adventurer''s Tavern', 'welcome-to-the-adventurers-tavern', 'Pull up a chair. Tell us who you are, which fantasy world you call home, and what you are currently playing or streaming.

Be kind to first-time adventurers, mark major spoilers clearly, and keep self-promotion in the Streamer Showcase.

Your next party might start with a simple hello.', true, '2026-11-17 12:00:00+00', '2026-11-17 12:00:00+00'),
  ('40000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', null, 'Weekly party finder: who is adventuring this weekend?', 'weekly-party-finder-this-weekend', 'Looking for a raid group, a co-op partner, or someone to explore with? Leave your game, platform, time zone and the kind of session you want.

Please keep scheduling details in this thread and be respectful of other people''s time.', false, '2026-11-17 09:00:00+00', '2026-11-17 09:00:00+00'),
  ('40000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', null, 'Which Final Fantasy job would you master in real life?', 'which-final-fantasy-job-would-you-master', 'Pick one job, one signature ability and one very real everyday problem it would solve.

No loot debates without at least one ridiculous theory.', false, '2026-11-16 20:00:00+00', '2026-11-16 20:00:00+00'),
  ('40000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000004', null, 'Show us your streaming setup', 'show-us-your-streaming-setup', 'From carefully lit battle stations to a laptop balanced beside the console, every setup has a story.

Share your channel, your current game and one piece of gear you would recommend to a new streamer.', false, '2026-11-16 18:00:00+00', '2026-11-16 18:00:00+00');

create index posts_status_created_idx on public.posts (status, created_at desc);
create index comments_post_idx on public.comments (post_id, created_at);
create index threads_category_idx on public.threads (category_id, is_pinned desc, updated_at desc);
create index replies_thread_idx on public.replies (thread_id, created_at);
create index reports_status_idx on public.reports (status, created_at desc);
create index sanctions_user_expiry_idx on public.user_sanctions (user_id, expires_at);