-- Private messages: one-to-one conversations between members.
--
-- Only the two people in a conversation can read it. Messages are sent through
-- send_message(), which checks blocks, restrictions and a rate limit. A member
-- can report a message they received; moderators then see a snapshot of that
-- message and the few before it, never the conversation itself.
-- Deleting an account deletes its conversations (both sides) and blocks.

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  -- auth.users rather than profiles: see the PostgREST note in 0034.
  user_a uuid not null references auth.users(id) on delete cascade,
  user_b uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  a_read_at timestamptz,
  b_read_at timestamptz,
  constraint conversations_pair_order check (user_a < user_b),
  constraint conversations_pair_unique unique (user_a, user_b)
);
create index if not exists conversations_user_b_idx on public.conversations (user_b);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references auth.users(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  constraint messages_body_length check (char_length(body) between 1 and 2000)
);
create index if not exists messages_conversation_idx on public.messages (conversation_id, created_at desc);
create index if not exists messages_sender_idx on public.messages (sender_id, created_at desc);

create table if not exists public.user_blocks (
  blocker_id uuid not null references auth.users(id) on delete cascade,
  blocked_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

create table if not exists public.message_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  reported_user_id uuid not null references auth.users(id) on delete cascade,
  message_id uuid not null,
  reason text not null,
  details text not null default '',
  -- Snapshot for moderators: the reported message and up to four before it.
  context jsonb not null,
  status text not null default 'open',
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  constraint message_reports_status_check check (status in ('open', 'resolved', 'dismissed')),
  constraint message_reports_reason_length check (char_length(reason) between 3 and 100),
  constraint message_reports_details_length check (char_length(details) <= 1000)
);
create index if not exists message_reports_created_idx on public.message_reports (created_at desc);

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.message_reports enable row level security;

-- Writes to conversations, messages and reports go through the functions below.
grant select on public.conversations to authenticated;
grant select on public.messages to authenticated;
grant select, insert, delete on public.user_blocks to authenticated;
grant select on public.message_reports to authenticated;
grant update (status, resolved_by, resolved_at) on public.message_reports to authenticated;
grant all on public.conversations, public.messages, public.user_blocks, public.message_reports to service_role;

drop policy if exists "Participants read conversations" on public.conversations;
create policy "Participants read conversations" on public.conversations
  for select to authenticated using (auth.uid() in (user_a, user_b));

drop policy if exists "Participants read messages" on public.messages;
create policy "Participants read messages" on public.messages
  for select to authenticated using (exists (
    select 1 from public.conversations c where c.id = conversation_id and auth.uid() in (c.user_a, c.user_b)
  ));

drop policy if exists "Members manage their blocks" on public.user_blocks;
create policy "Members manage their blocks" on public.user_blocks
  for all to authenticated using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());

drop policy if exists "Moderators and reporters read message reports" on public.message_reports;
create policy "Moderators and reporters read message reports" on public.message_reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_moderator(auth.uid()));

drop policy if exists "Moderators resolve message reports" on public.message_reports;
create policy "Moderators resolve message reports" on public.message_reports
  for update to authenticated using (public.is_moderator(auth.uid())) with check (public.is_moderator(auth.uid()));

-- Send a message, starting the conversation if needed. Returns the conversation id.
create or replace function public.send_message(_recipient uuid, _body text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  body text := btrim(coalesce(_body, ''));
  a uuid;
  b uuid;
  conv uuid;
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if _recipient = uid then
    raise exception 'You can''t message yourself' using errcode = '23514';
  end if;
  if not exists (select 1 from public.profiles where id = _recipient) then
    raise exception 'Member not found' using errcode = 'P0002';
  end if;
  if public.is_banned(uid) then
    raise exception 'You can''t send messages while your account is restricted' using errcode = '23514';
  end if;
  if exists (select 1 from public.user_blocks where blocker_id = uid and blocked_id = _recipient) then
    raise exception 'You blocked this member. Unblock them to send a message.' using errcode = '23514';
  end if;
  if exists (select 1 from public.user_blocks where blocker_id = _recipient and blocked_id = uid) then
    raise exception 'This member isn''t accepting messages from you' using errcode = '23514';
  end if;
  if char_length(body) = 0 then
    raise exception 'Write a message first' using errcode = '23514';
  end if;
  if char_length(body) > 2000 then
    raise exception 'Messages can be up to 2000 characters' using errcode = '23514';
  end if;
  if (select count(*) from public.messages where sender_id = uid and created_at > now() - interval '1 minute') >= 15 then
    raise exception 'You''re sending messages too quickly. Wait a minute and try again.' using errcode = '23514';
  end if;

  a := least(uid, _recipient);
  b := greatest(uid, _recipient);
  select id into conv from public.conversations where user_a = a and user_b = b;
  if conv is null then
    if (select count(*) from public.conversations where uid in (user_a, user_b) and created_at > now() - interval '1 day') >= 20 then
      raise exception 'You''ve started a lot of conversations today. Try again tomorrow.' using errcode = '23514';
    end if;
    insert into public.conversations (user_a, user_b) values (a, b)
      on conflict (user_a, user_b) do update set user_a = excluded.user_a
      returning id into conv;
  end if;

  insert into public.messages (conversation_id, sender_id, body) values (conv, uid, body);
  update public.conversations
    set last_message_at = now(),
        a_read_at = case when uid = user_a then now() else a_read_at end,
        b_read_at = case when uid = user_b then now() else b_read_at end
    where id = conv;
  return conv;
end;
$$;
revoke all on function public.send_message(uuid, text) from public, anon;
grant execute on function public.send_message(uuid, text) to authenticated;

create or replace function public.mark_conversation_read(_conversation_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.conversations
    set a_read_at = case when auth.uid() = user_a then now() else a_read_at end,
        b_read_at = case when auth.uid() = user_b then now() else b_read_at end
    where id = _conversation_id and auth.uid() in (user_a, user_b);
$$;
revoke all on function public.mark_conversation_read(uuid) from public, anon;
grant execute on function public.mark_conversation_read(uuid) to authenticated;

-- Conversations with a message the signed-in member hasn't read yet.
create or replace function public.my_unread_conversations()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select count(*)::integer from public.conversations
  where (user_a = auth.uid() and last_message_at > coalesce(a_read_at, '-infinity'))
     or (user_b = auth.uid() and last_message_at > coalesce(b_read_at, '-infinity'));
$$;
revoke all on function public.my_unread_conversations() from public, anon;
grant execute on function public.my_unread_conversations() to authenticated;

-- Report a received message. Moderators get a snapshot, not access to the conversation.
create or replace function public.report_message(_message_id uuid, _reason text, _details text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  msg public.messages%rowtype;
  snapshot jsonb;
  report_id uuid;
begin
  select m.* into msg from public.messages m
    join public.conversations c on c.id = m.conversation_id
    where m.id = _message_id and uid in (c.user_a, c.user_b);
  if not found then
    raise exception 'Message not found' using errcode = 'P0002';
  end if;
  if msg.sender_id = uid then
    raise exception 'You can only report messages you received' using errcode = '23514';
  end if;
  if exists (select 1 from public.message_reports where reporter_id = uid and message_id = _message_id) then
    raise exception 'You already reported this message' using errcode = '23514';
  end if;
  if (select count(*) from public.message_reports where reporter_id = uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'You''ve sent a lot of reports today. Try again tomorrow.' using errcode = '23514';
  end if;

  select coalesce(jsonb_agg(jsonb_build_object(
      'sender', coalesce(p.username, 'deleted'),
      'body', x.body,
      'created_at', x.created_at,
      'reported', x.id = msg.id
    ) order by x.created_at), '[]'::jsonb)
    into snapshot
    from (
      select id, sender_id, body, created_at from public.messages
      where conversation_id = msg.conversation_id and created_at <= msg.created_at
      order by created_at desc limit 5
    ) x
    left join public.profiles p on p.id = x.sender_id;

  insert into public.message_reports (reporter_id, reported_user_id, message_id, reason, details, context)
    values (uid, msg.sender_id, msg.id, btrim(_reason), btrim(coalesce(_details, '')), snapshot)
    returning id into report_id;

  insert into public.admin_notifications (kind, title, body, link)
    values ('message_report', 'A private message was reported', btrim(_reason), '/moderation#message-reports');
  return report_id;
end;
$$;
revoke all on function public.report_message(uuid, text, text) from public, anon;
grant execute on function public.report_message(uuid, text, text) to authenticated;

alter table public.admin_notifications drop constraint if exists admin_notifications_kind_check;
alter table public.admin_notifications add constraint admin_notifications_kind_check check (kind in ('streamer_application', 'message_report'));
