-- The panel shows live and new-content notifications separately.
drop function if exists public.my_live_push_status();
create function public.my_live_push_status()
returns table (may_send boolean, sent_last_24h integer, daily_limit integer, reachable_devices integer,
               content_sent_last_24h integer, content_daily_limit integer)
language sql
stable security definer
set search_path to ''
as $$
  select public.may_send_live_push(auth.uid()),
    (select count(*)::integer from public.push_sends s where s.streamer_id = auth.uid() and s.kind = 'live' and s.sent_at > now() - interval '24 hours'),
    public.live_push_daily_limit(),
    (select count(*)::integer from public.tag_follows f join public.push_subscriptions ps on ps.user_id = f.follower_id
       where f.tag_id = auth.uid() and f.notify and f.follower_id <> auth.uid()),
    (select count(*)::integer from public.push_sends s where s.streamer_id = auth.uid() and s.kind = 'content' and s.sent_at > now() - interval '24 hours'),
    public.content_push_daily_limit();
$$;
revoke all on function public.my_live_push_status() from public, anon;
grant execute on function public.my_live_push_status() to authenticated;
