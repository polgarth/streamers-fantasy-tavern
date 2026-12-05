-- Yearly plan: streamers are featured on the home page ("Featured streamers")
-- and listed first among live streams, while the plan lasts. Administrators
-- have every feature without paying, so they aren't featured; nor are muted
-- or banned members.
insert into public.premium_features (feature, min_term_months) values
  ('featured_streamer', 12)
on conflict (feature) do update set min_term_months = excluded.min_term_months;

-- Readable and filterable as a column (profiles.featured); public by design.
create or replace function public.featured(public.profiles)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select $1.role = 'streamer'
     and not public.has_role($1.id, 'admin')
     and not public.is_banned($1.id)
     and public.has_entitlement($1.id, 'featured_streamer');
$$;
revoke all on function public.featured(public.profiles) from public;
grant execute on function public.featured(public.profiles) to anon, authenticated, service_role;
