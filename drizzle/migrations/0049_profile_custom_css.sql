-- Custom CSS for a member's public profile ("Extended profile customisation",
-- the 3-month plan; admins have every feature). The browser parses and filters
-- the CSS and scopes it to the profile before showing it (src/lib/profile-css.ts).

alter table public.profiles add column if not exists custom_css text not null default '';
alter table public.profiles drop constraint if exists custom_css_length;
alter table public.profiles add constraint custom_css_length check (char_length(custom_css) <= 10000);

grant update (custom_css) on public.profiles to authenticated;

-- Setting or changing it needs the feature; clearing it is always allowed.
create or replace function public.check_profile_custom_css()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.custom_css is distinct from old.custom_css
     and new.custom_css <> ''
     and not public.has_entitlement(new.id, 'profile_customization') then
    raise exception 'Custom profile styles come with the 3-month plan';
  end if;
  return new;
end;
$$;

drop trigger if exists check_profile_custom_css on public.profiles;
create trigger check_profile_custom_css before update of custom_css on public.profiles
  for each row execute function public.check_profile_custom_css();

-- What visitors get: the CSS only while the member still has the feature.
create or replace function public.active_custom_css(public.profiles)
returns text language sql stable security definer set search_path = public as $$
  select case when $1.custom_css <> '' and public.has_entitlement($1.id, 'profile_customization')
    then $1.custom_css else '' end;
$$;
grant execute on function public.active_custom_css(public.profiles) to anon, authenticated;
