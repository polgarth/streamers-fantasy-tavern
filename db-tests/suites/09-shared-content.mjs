import { equal } from "../harness.mjs";
import { people, setRole } from "../fixtures.mjs";

export const title = "Shared clips and videos";

const p256dh = "B" + "a".repeat(86);
const auth = "b".repeat(22);
const video = (n) =>
  `https://www.tiktok.com/@creator/video/70000000000000000${String(n).padStart(2, "0")}`;

export default async function ({ tx, as, allows, blocks, expectValue }) {
  const { others } = await people(tx);
  const [creator, follower, member] = others;
  await setRole(tx, creator.id, "creator");
  await setRole(tx, follower.id, "user");
  await setRole(tx, member.id, "user");
  await tx`delete from public.shared_content where profile_id = ${creator.id}`;
  await tx`delete from public.push_sends where streamer_id = ${creator.id}`;
  await tx`insert into public.tag_follows (follower_id, tag_id, notify) values (${follower.id}, ${creator.id}, true)
    on conflict (follower_id, tag_id) do update set notify = true`;
  const share = (who, n, extra = {}) =>
    tx`insert into public.shared_content (profile_id, url, platform, title, thumbnail_url)
       values (${who}, ${video(n)}, 'tiktok', ${"Clip " + n}, ${extra.thumbnail ?? null}) returning id`;

  await as(follower.id);
  await allows(
    "the follower turns notifications on",
    () =>
      tx`select public.save_push_subscription(${"https://push.example.test/share"}, ${p256dh}, ${auth})`,
  );

  await as(member.id);
  await blocks("an ordinary member can't share", () => share(member.id, 1), /row-level security/);

  await as(creator.id);
  await blocks(
    "nobody can share in someone else's name",
    () => share(member.id, 1),
    /row-level security/,
  );
  await blocks(
    "links must start with https://",
    () =>
      tx`insert into public.shared_content (profile_id, url, title) values (${creator.id}, 'javascript:alert(1)', 'x')`,
    /check constraint/,
  );
  await blocks(
    "preview images only from the platforms' own servers",
    () => share(creator.id, 1, { thumbnail: "https://evil.example/tracker.png" }),
    /check constraint/,
  );
  const [first] = await share(creator.id, 1, {
    thumbnail: "https://p16-sign-va.tiktokcdn.com/obj/x.jpeg",
  });
  await blocks("the same link can't be shared twice", () => share(creator.id, 1), /already shared/);

  await as(null, "anon");
  await expectValue(
    "visitors see shared links",
    async () =>
      (await tx`select title from public.shared_content where id = ${first.id}`)[0]?.title,
    "Clip 1",
  );

  await as(member.id);
  await blocks(
    "only the author can send notifications about a link",
    () => tx`select * from public.claim_content_push(${first.id})`,
    /not open to your account|Unknown link/,
  );
  await allows(
    "others can't remove someone's link (no rows touched)",
    () => tx`delete from public.shared_content where id = ${first.id} returning id`,
    (rows) => equal(rows.length, 0, "rows"),
  );

  await as(creator.id);
  await allows(
    "sharing notifies followers who rang the bell",
    () => tx`select * from public.claim_content_push(${first.id})`,
    (rows) => equal(rows.length, 1, "devices"),
  );
  await blocks(
    "each link notifies only once",
    () => tx`select * from public.claim_content_push(${first.id})`,
    /already notified/,
  );
  for (const n of [2, 3]) {
    const [row] = await share(creator.id, n);
    await tx`select * from public.claim_content_push(${row.id})`;
  }
  const [fourth] = await share(creator.id, 4);
  await blocks(
    "at most 3 new-content notifications a day",
    () => tx`select * from public.claim_content_push(${fourth.id})`,
    /today's limit of 3 new-content/,
  );
  await expectValue(
    "…and they don't use up live notifications",
    async () => (await tx`select sent_last_24h from public.my_live_push_status()`)[0].sent_last_24h,
    0,
  );
  for (const n of [5, 6, 7, 8, 9, 10]) await share(creator.id, n);
  await blocks("at most 10 links a day", () => share(creator.id, 11), /up to 10 links a day/);
  await allows(
    "the author can remove their link",
    () => tx`delete from public.shared_content where id = ${fourth.id} returning id`,
    (rows) => equal(rows.length, 1, "rows"),
  );

  await setRole(tx, creator.id, "user");
  await as(creator.id);
  await blocks(
    "after the rank is taken away, no new links",
    () => share(creator.id, 12),
    /row-level security/,
  );
}
