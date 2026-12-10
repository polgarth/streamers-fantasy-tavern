import { people, setRole } from "../fixtures.mjs";

export const title = "Role frames";

const roleFrames = (tx, userId) => tx`
  select f.for_role from public.frame_grants g join public.avatar_frames f on f.id = g.frame_id
  where g.user_id = ${userId} and f.for_role is not null order by f.for_role`;

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { admin, others } = await people(tx);
  const [member] = others;
  await setRole(tx, member.id, "user");

  await asOwner();
  await expectValue(
    "the administrator has the administrator frame",
    async () => (await roleFrames(tx, admin.id)).map((row) => row.for_role),
    ["admin"],
  );
  await expectValue(
    "a member has no role frame",
    async () => (await roleFrames(tx, member.id)).length,
    0,
  );

  await as(admin.id);
  await allows(
    "making someone a moderator…",
    () => tx`select public.set_member_role(${member.id}, 'moderator')`,
  );
  await asOwner();
  await expectValue(
    "…gives them the moderator frame",
    async () => (await roleFrames(tx, member.id)).map((row) => row.for_role),
    ["moderator"],
  );
  await tx`update public.profiles set worn_frame_id = (select g.id from public.frame_grants g join public.avatar_frames f on f.id = g.frame_id where g.user_id = ${member.id} and f.for_role = 'moderator') where id = ${member.id}`;

  await as(admin.id);
  await allows(
    "taking the role away…",
    () => tx`select public.set_member_role(${member.id}, 'user')`,
  );
  await asOwner();
  await expectValue(
    "…takes the frame away",
    async () => (await roleFrames(tx, member.id)).length,
    0,
  );
  await expectValue(
    "…and takes it off if it was worn",
    async () =>
      (await tx`select worn_frame_id from public.profiles where id = ${member.id}`)[0]
        .worn_frame_id,
    null,
  );

  await as(member.id);
  await blocks(
    "nobody can give themselves a role frame",
    () =>
      tx`insert into public.frame_grants (frame_id, user_id, granted_by, kind) select id, ${member.id}, ${member.id}, 'gift' from public.avatar_frames where for_role = 'admin'`,
    /row-level security|follows you/,
  );
}
