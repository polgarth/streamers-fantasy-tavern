-- Publishes each member's highest role on their profile so the site can colour
-- avatar rings by role. user_roles stays private (members only read their own);
-- profiles.role is a read-only copy kept in sync by triggers.

alter table public.profiles add column if not exists role public.app_role not null default 'user';

-- Same order as highestRole() in src/lib/permissions.ts.
create or replace function public.highest_role(_user_id uuid)
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select r.role from public.user_roles r where r.user_id = _user_id
     order by case r.role when 'admin' then 4 when 'moderator' then 3 when 'streamer' then 2 else 1 end desc
     limit 1),
    'user'::public.app_role
  );
$$;

-- Keep profiles.role in step with user_roles.
create or replace function public.sync_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid;
begin
  if tg_op = 'DELETE' then uid := old.user_id; else uid := new.user_id; end if;
  perform set_config('crystal.syncing_role', 'on', true);
  update public.profiles set role = public.highest_role(uid) where id = uid;
  perform set_config('crystal.syncing_role', 'off', true);
  if tg_op = 'UPDATE' and old.user_id is distinct from new.user_id then
    perform set_config('crystal.syncing_role', 'on', true);
    update public.profiles set role = public.highest_role(old.user_id) where id = old.user_id;
    perform set_config('crystal.syncing_role', 'off', true);
  end if;
  return null;
end;
$$;

drop trigger if exists sync_profile_role on public.user_roles;
create trigger sync_profile_role
after insert or update or delete on public.user_roles
for each row execute function public.sync_profile_role();

-- Nobody can set profiles.role directly: it always follows user_roles.
create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.role := public.highest_role(new.id);
  elsif new.role is distinct from old.role and coalesce(current_setting('crystal.syncing_role', true), 'off') <> 'on' then
    new.role := old.role;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
before insert or update on public.profiles
for each row execute function public.protect_profile_role();

-- Backfill existing members.
select set_config('crystal.syncing_role', 'on', true);
update public.profiles set role = public.highest_role(id);
select set_config('crystal.syncing_role', 'off', true);
