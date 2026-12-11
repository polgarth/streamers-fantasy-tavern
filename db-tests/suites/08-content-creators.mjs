import { equal } from "../harness.mjs";
import { people, setRole } from "../fixtures.mjs";

export const title = "Content creators";

const about = "I cut Final Fantasy lore clips for TikTok and YouTube Shorts every week.";

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { admin, others } = await people(tx);
  const [creator, fan] = others;
  await setRole(tx, creator.id, "user");
  await setRole(tx, fan.id, "user");
  await tx`delete from public.streamer_applications where user_id = ${creator.id}`;
  await tx`delete from public.tag_follows where tag_id = ${creator.id}`;

  await as(creator.id);
  await blocks(
    "an application can only ask for the streamer or creator rank",
    () =>
      tx`insert into public.streamer_applications (user_id, links, about, kind) values (${creator.id}, ${["https://tiktok.com/@x"]}, ${about}, 'admin')`,
    /check constraint/,
  );
  const [application] =
    await tx`insert into public.streamer_applications (user_id, links, about, kind) values (${creator.id}, ${["https://tiktok.com/@x"]}, ${about}, 'creator') returning id`;

  await as(admin.id);
  await expectValue(
    "the administrator is told they want to be a content creator",
    async () =>
      (
        await tx`select title from public.admin_notifications where application_id = ${application.id}`
      )[0]?.title.endsWith("wants to become a content creator"),
    true,
  );
  await allows(
    "approving gives the content creator rank",
    () => tx`select public.review_streamer_application(${application.id}, true)`,
  );

  await asOwner();
  await expectValue(
    "…the member is now a content creator, also on the public profile",
    async () => (await tx`select role::text from public.profiles where id = ${creator.id}`)[0].role,
    "creator",
  );

  await as(creator.id);
  await allows(
    "a content creator can write a blog post",
    () =>
      tx`insert into public.posts (author_id, title, slug, content) values (${creator.id}, 'Clip night', ${"clip-night-" + Date.now()}, 'Hello') returning id`,
    (rows) => equal(rows.length, 1, "rows"),
  );
  await allows(
    "a content creator can go live",
    () => tx`update public.profiles set is_live = true where id = ${creator.id} returning is_live`,
    (rows) => equal(rows[0]?.is_live, true),
  );
  await allows(
    "a content creator can connect Twitch",
    () => tx`select public.create_oauth_state('twitch')`,
  );
  await expectValue(
    "a content creator may send live notifications",
    async () => (await tx`select public.may_send_live_push(${creator.id}) as ok`)[0].ok,
    true,
  );
  await blocks(
    "a content creator can't apply again",
    () =>
      tx`insert into public.streamer_applications (user_id, links, about) values (${creator.id}, ${["https://tiktok.com/@x"]}, ${about})`,
    /already have the Streamer/,
  );

  await as(fan.id);
  await allows(
    "members can follow a content creator",
    () =>
      tx`insert into public.tag_follows (follower_id, tag_id) values (${fan.id}, ${creator.id}) returning tag_id`,
    (rows) => equal(rows.length, 1, "rows"),
  );
  await blocks(
    "an ordinary member still can't write blog posts",
    () =>
      tx`insert into public.posts (author_id, title, slug, content) values (${fan.id}, 'x', ${"x-" + Date.now()}, 'x')`,
    /row-level security/,
  );

  await as(admin.id);
  await allows(
    "taking the rank away ends the live status",
    () => tx`select public.set_member_role(${creator.id}, 'user')`,
  );
  await asOwner();
  await expectValue(
    "…and they are no longer live",
    async () => (await tx`select is_live from public.profiles where id = ${creator.id}`)[0].is_live,
    false,
  );
}
