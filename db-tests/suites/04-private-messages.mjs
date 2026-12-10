import { people, setRole } from "../fixtures.mjs";

export const title = "Private messages, blocks and message reports";

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { admin, others } = await people(tx);
  const [alice, bob, carol] = others;
  for (const person of [alice, bob, carol]) await setRole(tx, person.id, "user");
  await tx`delete from public.user_blocks where blocker_id in (${alice.id}, ${bob.id}, ${carol.id})`;
  const count = (query) => async () => (await query)[0].n;

  await as(alice.id);
  await blocks(
    "nobody can message themselves",
    () => tx`select public.send_message(${alice.id}, 'hi')`,
    /message yourself/,
  );
  await blocks(
    "empty messages are refused",
    () => tx`select public.send_message(${bob.id}, '   ')`,
    /Write a message first/,
  );
  await blocks(
    "messages are at most 2000 characters",
    () => tx`select public.send_message(${bob.id}, ${"x".repeat(2001)})`,
    /2000 characters/,
  );
  await blocks(
    "conversations can't be created directly",
    () => tx`insert into public.conversations (user_a, user_b) values (${alice.id}, ${bob.id})`,
    /permission denied/,
  );
  await allows(
    "a member can message another member",
    () => tx`select public.send_message(${bob.id}, 'Hello Bob')`,
  );
  const [conversation] =
    await tx`select c.id from public.conversations c where ${alice.id} in (c.user_a, c.user_b) and ${bob.id} in (c.user_a, c.user_b)`;
  await blocks(
    "messages can't be inserted directly",
    () =>
      tx`insert into public.messages (conversation_id, sender_id, body) values (${conversation.id}, ${alice.id}, 'x')`,
    /permission denied/,
  );
  await expectValue(
    "the sender has nothing unread",
    count(tx`select public.my_unread_conversations() as n`),
    0,
  );

  await as(bob.id);
  await expectValue(
    "the recipient sees one unread conversation",
    count(tx`select public.my_unread_conversations() as n`),
    1,
  );
  await allows(
    "opening the conversation marks it read",
    () => tx`select public.mark_conversation_read(${conversation.id})`,
  );
  await expectValue(
    "…and the counter clears",
    count(tx`select public.my_unread_conversations() as n`),
    0,
  );

  await as(carol.id);
  await expectValue(
    "an outsider sees none of the conversation",
    count(
      tx`select count(*)::int as n from public.messages where conversation_id = ${conversation.id}`,
    ),
    0,
  );
  await as(admin.id);
  await expectValue(
    "not even the administrator can read it",
    count(
      tx`select count(*)::int as n from public.messages where conversation_id = ${conversation.id}`,
    ),
    0,
  );

  const [message] = await (async () => {
    await asOwner();
    return tx`select id from public.messages where conversation_id = ${conversation.id} limit 1`;
  })();
  await as(alice.id);
  await blocks(
    "you can't report your own message",
    () => tx`select public.report_message(${message.id}, 'Spam', '')`,
    /messages you received/,
  );
  await as(carol.id);
  await blocks(
    "an outsider can't report it",
    () => tx`select public.report_message(${message.id}, 'Spam', '')`,
    /Message not found/,
  );
  await as(bob.id);
  await allows(
    "the recipient can report it",
    () => tx`select public.report_message(${message.id}, 'Harassment or hate', '')`,
  );
  await blocks(
    "…once",
    () => tx`select public.report_message(${message.id}, 'Spam', '')`,
    /already reported/,
  );
  await allows(
    "the recipient can block the sender",
    () =>
      tx`insert into public.user_blocks (blocker_id, blocked_id) values (${bob.id}, ${alice.id})`,
  );
  await blocks(
    "a member can't block on someone else's behalf",
    () =>
      tx`insert into public.user_blocks (blocker_id, blocked_id) values (${alice.id}, ${carol.id})`,
    /row-level security/,
  );
  await as(alice.id);
  await blocks(
    "a blocked member can't send messages",
    () => tx`select public.send_message(${bob.id}, 'hey')`,
    /isn't accepting messages/,
  );
  await expectValue(
    "blocks are private to the blocker",
    count(tx`select count(*)::int as n from public.user_blocks`),
    0,
  );

  await as(admin.id);
  await allows(
    "moderators see a snapshot of the reported message",
    () =>
      tx`select jsonb_array_length(context) as n from public.message_reports where message_id = ${message.id}`,
    (rows) => {
      if (rows[0]?.n !== 1) throw new Error(`snapshot length ${rows[0]?.n}`);
    },
  );
  await blocks(
    "moderators can't edit the snapshot",
    () => tx`update public.message_reports set context = '[]' where message_id = ${message.id}`,
    /permission denied/,
  );

  await asOwner();
  await tx`insert into public.user_sanctions (user_id, kind, reason, expires_at) values (${carol.id}, 'mute', 'test', now() + interval '1 day')`;
  await as(carol.id);
  await blocks(
    "muted members can't send messages",
    () => tx`select public.send_message(${bob.id}, 'hi')`,
    /restricted/,
  );

  await as(null, "anon");
  await blocks(
    "visitors can't read messages",
    () => tx`select count(*) from public.messages`,
    /permission denied/,
  );
}
