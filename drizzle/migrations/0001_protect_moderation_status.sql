-- Only moderators/admins may hide or unhide content.
-- Authors keep the ability to edit their own text, and streamers can still
-- switch their own posts between 'draft' and 'published' unless staff hid them.

create or replace function public.protect_content_status()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if public.is_moderator(auth.uid()) then
    return new;
  end if;

  if tg_table_name = 'posts' then
    if old.status = 'hidden' or new.status = 'hidden' then
      new.status := old.status;
    end if;
  else
    new.status := old.status;
  end if;

  return new;
end;
$$;

create trigger protect_post_status before update on public.posts
for each row execute procedure public.protect_content_status();

create trigger protect_comment_status before update on public.comments
for each row execute procedure public.protect_content_status();

create trigger protect_thread_status before update on public.threads
for each row execute procedure public.protect_content_status();

create trigger protect_reply_status before update on public.replies
for each row execute procedure public.protect_content_status();
