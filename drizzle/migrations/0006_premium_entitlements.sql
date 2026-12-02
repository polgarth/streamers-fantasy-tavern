-- Foundation for premium features ("entitlements"): what each member may use.
-- Nobody has premium yet. Periods will be created only by the payment webhook
-- (stage E5, running as service_role); browsers can read their own rows but
-- never write them. Features are checked on the server with has_entitlement().

-- Which premium term unlocks each feature. Keep in step with src/lib/premium.ts
-- (src/test/premium.test.ts compares the two).
create table if not exists public.premium_features (
  feature text primary key,
  min_term_months smallint not null check (min_term_months in (1, 3, 12))
);

insert into public.premium_features (feature, min_term_months) values
  ('profile_stats', 1),
  ('viewer_push', 1),
  ('custom_tag', 1),
  ('premium_frame', 3),
  ('profile_customization', 3),
  ('animated_avatar', 12)
on conflict (feature) do update set min_term_months = excluded.min_term_months;

alter table public.premium_features enable row level security;
revoke all on public.premium_features from anon, authenticated;
grant select on public.premium_features to anon, authenticated;
grant all on public.premium_features to service_role;
drop policy if exists "Anyone can read the premium feature list" on public.premium_features;
create policy "Anyone can read the premium feature list" on public.premium_features for select to anon, authenticated using (true);

-- One row per paid (or manually granted) period. The 3-month and yearly extras
-- need a period bought for that term; time spent on monthly renewals doesn't add up.
create table if not exists public.premium_periods (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  term_months smallint not null check (term_months in (1, 3, 12)),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null,
  source text not null check (source in ('payment', 'manual')),
  -- Payment provider's id for the charge, so a repeated webhook can't add a second period.
  external_ref text unique,
  created_at timestamptz not null default now(),
  constraint premium_period_order check (ends_at > starts_at)
);

create index if not exists premium_periods_user_idx on public.premium_periods (user_id, ends_at desc);

alter table public.premium_periods enable row level security;
revoke all on public.premium_periods from anon, authenticated;
grant select on public.premium_periods to authenticated;
grant all on public.premium_periods to service_role;
drop policy if exists "Members read their own premium periods" on public.premium_periods;
create policy "Members read their own premium periods" on public.premium_periods for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- Features a member can use right now. Administrators get everything so they can
-- test premium screens.
create or replace function public.entitlements(_user_id uuid)
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(array_agg(f.feature order by f.feature), '{}')
  from public.premium_features f
  where _user_id is not null and (
    public.has_role(_user_id, 'admin')
    or exists (
      select 1 from public.premium_periods p
      where p.user_id = _user_id
        and p.starts_at <= now() and p.ends_at > now()
        and p.term_months >= f.min_term_months
    )
  );
$$;

create or replace function public.has_entitlement(_user_id uuid, _feature text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select _feature = any(public.entitlements(_user_id));
$$;

create or replace function public.my_entitlements()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select public.entitlements(auth.uid());
$$;

revoke all on function public.entitlements(uuid) from public, anon, authenticated;
revoke all on function public.has_entitlement(uuid, text) from public, anon;
revoke all on function public.my_entitlements() from public, anon;
grant execute on function public.has_entitlement(uuid, text) to authenticated, service_role;
grant execute on function public.my_entitlements() to authenticated, service_role;
grant execute on function public.entitlements(uuid) to service_role;
