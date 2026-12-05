-- Yearly plan: a gold "Legend" badge next to the member's name, shown while
-- the plan lasts. Members may hide it (profiles.show_legend = false). For
-- administrators it's off unless they turn it on in the Wardrobe (they have
-- every feature without paying, so it would otherwise always show).
insert into public.premium_features (feature, min_term_months) values
  ('legend_badge', 12)
on conflict (feature) do update set min_term_months = excluded.min_term_months;

alter table public.profiles add column if not exists show_legend boolean;

-- Whether the Legend badge shows next to this member's name. Readable as a
-- column (profiles.legend) in profile embeds; it's public by design.
create or replace function public.legend(public.profiles)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce($1.show_legend, not public.has_role($1.id, 'admin'))
     and public.has_entitlement($1.id, 'legend_badge');
$$;
revoke all on function public.legend(public.profiles) from public;
grant execute on function public.legend(public.profiles) to anon, authenticated, service_role;

create or replace function public.set_show_legend(_show boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first' using errcode = '42501';
  end if;
  update public.profiles set show_legend = _show where id = auth.uid();
end;
$$;
revoke all on function public.set_show_legend(boolean) from public, anon;
grant execute on function public.set_show_legend(boolean) to authenticated;
