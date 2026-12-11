import { equal } from "../harness.mjs";
import { people, setRole } from "../fixtures.mjs";

export const title = "Streamer applications and administrator notifications";

const about = "I stream Final Fantasy and Zelda three evenings a week and love lore talks.";

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { admin, others } = await people(tx);
  const [member] = others;
  await setRole(tx, member.id, "user");
  await tx`delete from public.streamer_applications where user_id = ${member.id}`;
  const apply = (links, text = about) =>
    tx`insert into public.streamer_applications (user_id, links, about) values (${member.id}, ${links}, ${text}) returning id, status`;

  await as(member.id);
  await blocks(
    "the text must be at least 50 characters",
    () => apply(["https://twitch.tv/x"], "too short"),
    /at least 50 characters/,
  );
  await blocks(
    "links must be web addresses",
    () => apply(["javascript:alert(1)"]),
    /full web address/,
  );
  await blocks(
    "at most five links",
    () => apply(Array(6).fill("https://example.com")),
    /links_count/,
  );
  await allows(
    "a member can apply",
    () => apply(["https://twitch.tv/x"]),
    (rows) => equal(rows[0].status, "pending"),
  );
  await blocks(
    "only one application can wait at a time",
    () => apply(["https://twitch.tv/x"]),
    /already waiting/,
  );
  await blocks(
    "a member can't approve their own application",
    () =>
      tx`update public.streamer_applications set status = 'approved' where user_id = ${member.id}`,
    /permission denied/,
  );
  await expectValue(
    "a member can't read administrator notifications",
    async () => (await tx`select count(*)::int as n from public.admin_notifications`)[0].n,
    0,
  );
  const [application] =
    await tx`select id from public.streamer_applications where user_id = ${member.id}`;
  await blocks(
    "a member can't review applications",
    () => tx`select public.review_streamer_application(${application.id}, true)`,
    /Administrator access required/,
  );

  await as(admin.id);
  await expectValue(
    "the administrator is notified",
    async () =>
      (
        await tx`select count(*)::int as n from public.admin_notifications where application_id = ${application.id}`
      )[0].n,
    1,
  );
  await blocks(
    "notifications can't be rewritten, only marked read",
    () =>
      tx`update public.admin_notifications set title = 'x' where application_id = ${application.id}`,
    /permission denied/,
  );
  await allows(
    "the administrator rejects",
    () => tx`select public.review_streamer_application(${application.id}, false)`,
  );
  await blocks(
    "an application is reviewed only once",
    () => tx`select public.review_streamer_application(${application.id}, true)`,
    /already been reviewed/,
  );

  await as(member.id);
  await blocks("after a rejection, wait 7 days", () => apply(["https://twitch.tv/x"]), /7 days/);
  await asOwner();
  await tx`update public.streamer_applications set reviewed_at = now() - interval '8 days' where id = ${application.id}`;
  await as(member.id);
  const [second] = await apply(["https://youtube.com/@x"]);
  await as(admin.id);
  await allows(
    "approving grants the streamer role",
    () => tx`select public.review_streamer_application(${second.id}, true)`,
  );
  await asOwner();
  await expectValue(
    "…the member is now a streamer",
    async () =>
      (await tx`select role from public.user_roles where user_id = ${member.id}`).map(
        (row) => row.role,
      ),
    ["streamer"],
  );
  await as(member.id);
  await blocks(
    "streamers can't apply again",
    () => apply(["https://twitch.tv/x"]),
    /already have the Streamer/,
  );
}
