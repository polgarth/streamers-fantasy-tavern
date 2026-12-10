import { people, setRole } from "../fixtures.mjs";

export const title = "Live notifications";

const p256dh = "B" + "a".repeat(86);
const auth = "b".repeat(22);
const endpoint = (name) => `https://push.example.test/${name}`;

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { others } = await people(tx);
  const [streamer, follower, stranger] = others;
  await setRole(tx, streamer.id, "streamer");
  await setRole(tx, follower.id, "user");
  await setRole(tx, stranger.id, "user");
  await tx`update public.profiles set is_live = false where id = ${streamer.id}`;
  await tx`delete from public.push_sends where streamer_id = ${streamer.id}`;
  await tx`insert into public.tag_follows (follower_id, tag_id, notify) values (${follower.id}, ${streamer.id}, true)
    on conflict (follower_id, tag_id) do update set notify = true`;
  await tx`delete from public.tag_follows where follower_id = ${stranger.id} and tag_id = ${streamer.id}`;

  await as(follower.id);
  await allows(
    "a member can turn notifications on for their device",
    () => tx`select public.save_push_subscription(${endpoint("follower")}, ${p256dh}, ${auth})`,
  );
  await blocks(
    "a member can't read the encryption keys back",
    () => tx`select p256dh from public.push_subscriptions`,
    /permission denied/,
  );
  await as(stranger.id);
  await allows(
    "a stranger saves their own device too",
    () => tx`select public.save_push_subscription(${endpoint("stranger")}, ${p256dh}, ${auth})`,
  );
  await expectValue(
    "nobody sees someone else's devices",
    async () =>
      (
        await tx`select endpoint from public.push_subscriptions where endpoint = ${endpoint("follower")}`
      ).length,
    0,
  );
  await blocks(
    "a member without the streamer role can't send",
    () => tx`select * from public.claim_live_push()`,
    /not open to your account/,
  );

  await as(streamer.id);
  await expectValue(
    "a streamer may send",
    async () => (await tx`select may_send from public.my_live_push_status()`)[0].may_send,
    true,
  );
  await blocks(
    "a streamer must be live to send",
    () => tx`select * from public.claim_live_push()`,
    /Go live/,
  );

  await asOwner();
  await tx`update public.profiles set is_live = true where id = ${streamer.id}`;
  await as(streamer.id);
  let sendId;
  await expectValue(
    "going live reaches only followers who asked for it",
    async () => {
      const rows = await tx`select * from public.claim_live_push()`;
      sendId = rows[0]?.send_id;
      return rows.map((row) => row.endpoint);
    },
    [endpoint("follower")],
  );

  await as(stranger.id);
  await blocks(
    "nobody else can report on a streamer's send",
    () => tx`select public.finish_live_push(${sendId}, 0, '{}', '{}')`,
    /Unknown send/,
  );

  await as(streamer.id);
  await allows(
    "a stranger's device can't be deleted through a send report",
    () => tx`select public.finish_live_push(${sendId}, 0, '{}', ${[endpoint("stranger")]})`,
  );
  await asOwner();
  await expectValue(
    "…so it is still there",
    async () =>
      (await tx`select 1 from public.push_subscriptions where endpoint = ${endpoint("stranger")}`)
        .length,
    1,
  );

  await as(streamer.id);
  await allows("a second notification today", () => tx`select * from public.claim_live_push()`);
  await allows("a third notification today", () => tx`select * from public.claim_live_push()`);
  await blocks(
    "the fourth in 24 hours is over the limit",
    () => tx`select * from public.claim_live_push()`,
    /limit of 3/,
  );

  await allows(
    "a device the push service says is gone is forgotten",
    () => tx`select public.finish_live_push(${sendId}, 0, '{}', ${[endpoint("follower")]})`,
  );
  await asOwner();
  await expectValue(
    "…and removed",
    async () =>
      (await tx`select 1 from public.push_subscriptions where endpoint = ${endpoint("follower")}`)
        .length,
    0,
  );
}
