-- Role frames: a frame that comes with a role. Everyone with that role has it
-- (full picture, with effects), and it goes away when the role is taken away.
-- The administrator gets the red dragon flames, moderators the blue flames.
-- Role frames have no streamer owner, so nobody can give them as a gift.

alter table public.avatar_frames add column if not exists for_role public.app_role;
comment on column public.avatar_frames.for_role is 'Everyone with this role has the frame; null for streamer frames.';
create unique index if not exists avatar_frames_one_per_role on public.avatar_frames (for_role) where for_role is not null;

-- Gives a member the frames of their roles and takes away the ones they lost.
-- Role grants are kind 'own' with no giver, so gifts and streamer frames are never touched.
create or replace function public.sync_role_frames(_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.frame_grants g
    using public.avatar_frames f
    where g.frame_id = f.id and g.user_id = _user_id and g.kind = 'own' and g.granted_by is null
      and f.for_role is not null
      and not exists (select 1 from public.user_roles r where r.user_id = _user_id and r.role = f.for_role);
  insert into public.frame_grants (frame_id, user_id, granted_by, kind, effects)
    select f.id, _user_id, null, 'own', true
    from public.avatar_frames f
    join public.user_roles r on r.role = f.for_role and r.user_id = _user_id
    where exists (select 1 from auth.users u where u.id = _user_id)
    on conflict (frame_id, user_id) do nothing;
end;
$$;
revoke all on function public.sync_role_frames(uuid) from public, anon, authenticated;

create or replace function public.sync_role_frames_trigger()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.sync_role_frames(case when tg_op = 'DELETE' then old.user_id else new.user_id end);
  return null;
end;
$$;
revoke all on function public.sync_role_frames_trigger() from public, anon, authenticated;

drop trigger if exists sync_role_frames on public.user_roles;
create trigger sync_role_frames after insert or delete or update on public.user_roles
  for each row execute function public.sync_role_frames_trigger();

insert into public.avatar_frames (name, full_path, simple_path, spark_color, hole, effect, for_role)
select 'Administrator flames', '/frames/admin-flames.webp', '/frames/admin-flames.webp', '#ff6a1f', 0.271, 'smoke', 'admin'
where not exists (select 1 from public.avatar_frames where for_role = 'admin' or lower(name) = 'administrator flames');

insert into public.avatar_frames (name, full_path, simple_path, spark_color, hole, effect, for_role)
select 'Moderator flames', '/frames/moderator-flames.webp', '/frames/moderator-flames.webp', '#3d9bff', 0.299, 'smoke', 'moderator'
where not exists (select 1 from public.avatar_frames where for_role = 'moderator' or lower(name) = 'moderator flames');

-- Everyone who already has those roles.
select public.sync_role_frames(r.user_id) from (select distinct user_id from public.user_roles where role in ('admin', 'moderator')) r;
