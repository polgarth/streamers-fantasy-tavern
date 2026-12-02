-- Streamer panel: the list of people who follow your tag, with their public
-- name and profile link. Only the tag's owner gets the list, and only public
-- profile fields are returned (no email, no notification choices).
create or replace function public.my_tag_followers()
returns table (
  username text,
  display_name text,
  avatar_url text,
  role public.app_role,
  is_live boolean,
  followed_at timestamptz,
  shows_tag boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.username, p.display_name, p.avatar_url, p.role, p.is_live, f.created_at,
         coalesce(p.shown_tag_id = f.tag_id, false)
  from public.tag_follows f
  join public.profiles p on p.id = f.follower_id
  where f.tag_id = auth.uid()
  order by f.created_at desc;
$$;
revoke all on function public.my_tag_followers() from public, anon;
grant execute on function public.my_tag_followers() to authenticated;
