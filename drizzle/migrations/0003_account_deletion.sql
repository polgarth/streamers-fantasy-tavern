-- Lets members delete their own account (GDPR right to erasure).
--
-- What happens to their data:
--   * login, profile, roles, stream links, sanctions and reports they filed: deleted
--     (existing ON DELETE CASCADE from auth.users / profiles);
--   * their comments and forum replies: deleted (cascade);
--   * their blog posts: deleted here, together with the comments on them;
--   * their forum threads: kept so other members' replies survive, with the
--     author removed and marked as a deleted member.

alter table public.threads add column if not exists author_deleted boolean not null default false;

create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;

  delete from public.posts where author_id = uid;
  update public.threads set author_deleted = true where author_id = uid;
  -- threads.author_id becomes null via ON DELETE SET NULL; everything else cascades.
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
