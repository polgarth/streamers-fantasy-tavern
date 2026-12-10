-- Live notifications open to every streamer (decided 2026-12-10): pressing
-- Go live notifies followers who switched notifications on for that streamer.
-- The daily limit (live_push_daily_limit(), 3 per 24 hours) still applies.
create or replace function public.may_send_live_push(_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.has_role(_user_id, 'admin') or public.has_role(_user_id, 'streamer');
$$;
