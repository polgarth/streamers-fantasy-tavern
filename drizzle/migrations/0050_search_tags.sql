-- Search tags: up to 8 keywords (games, genres, style) a streamer or content
-- creator adds to their profile, so viewers can find them on /streamers.
-- Not to be confused with streamer_tags, the "fan badge" followers wear.

alter table public.profiles add column if not exists search_tags text[] not null default '{}';

grant select (search_tags) on public.profiles to anon, authenticated;
grant update (search_tags) on public.profiles to authenticated;

create or replace function public.check_search_tags()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.search_tags is not distinct from old.search_tags then
    return new;
  end if;
  if cardinality(new.search_tags) = 0 then
    return new;
  end if;
  if not (public.has_role(new.id, 'streamer') or public.has_role(new.id, 'admin')) then
    raise exception 'Only streamers and content creators can add search tags' using errcode = '42501';
  end if;
  if array_ndims(new.search_tags) <> 1 or cardinality(new.search_tags) > 8 then
    raise exception 'You can add up to 8 tags' using errcode = '23514';
  end if;
  if exists (
    select 1 from unnest(new.search_tags) as t(tag)
    where tag is null or tag !~ '^[[:alnum:]][[:alnum:] ''&+:.-]{1,29}$'
  ) then
    raise exception 'Tags are 2 to 30 letters, numbers or spaces' using errcode = '23514';
  end if;
  if (select count(distinct lower(tag)) from unnest(new.search_tags) as t(tag))
     <> cardinality(new.search_tags) then
    raise exception 'Each tag can be added once' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists check_search_tags on public.profiles;
create trigger check_search_tags before insert or update of search_tags on public.profiles
  for each row execute function public.check_search_tags();
