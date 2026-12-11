import { people, setRole } from "../fixtures.mjs";

export const title = "Following streamers and giving frames";

export default async function ({ tx, as, allows, blocks }) {
  const { admin, others } = await people(tx);
  const [streamer, member, other] = others;
  await setRole(tx, streamer.id, "streamer");
  await setRole(tx, member.id, "user");
  await setRole(tx, other.id, "user");

  await as(member.id);
  await allows(
    "a member can follow a streamer",
    () =>
      tx`insert into public.tag_follows (follower_id, tag_id) values (${member.id}, ${streamer.id}) on conflict do nothing`,
  );
  await allows(
    "a member can follow the administrator",
    () =>
      tx`insert into public.tag_follows (follower_id, tag_id) values (${member.id}, ${admin.id}) on conflict do nothing`,
  );
  await blocks(
    "nobody can follow themselves",
    () =>
      tx`insert into public.tag_follows (follower_id, tag_id) values (${member.id}, ${member.id})`,
    /can't follow yourself/,
  );
  await blocks(
    "plain members can't be followed",
    () =>
      tx`insert into public.tag_follows (follower_id, tag_id) values (${member.id}, ${other.id})`,
    /Only streamers and content creators can be followed/,
  );
  await blocks(
    "a member can't follow on someone else's behalf",
    () =>
      tx`insert into public.tag_follows (follower_id, tag_id) values (${other.id}, ${streamer.id})`,
    /row-level security/,
  );

  const [frame] = await tx`select id from public.avatar_frames where for_role is null limit 1`;
  await blocks(
    "a member can't grant themselves a full frame",
    () =>
      tx`insert into public.frame_grants (frame_id, user_id, granted_by, kind) values (${frame.id}, ${member.id}, ${member.id}, 'own')`,
    /row-level security/,
  );
  await blocks(
    "a member can't give frames",
    () =>
      tx`insert into public.frame_grants (frame_id, user_id, granted_by, kind) values (${frame.id}, ${other.id}, ${member.id}, 'gift')`,
    /row-level security|follows you/,
  );

  await as(streamer.id);
  await blocks(
    "a streamer can only gift a frame to their own followers",
    () =>
      tx`insert into public.frame_grants (frame_id, user_id, granted_by, kind) values (${frame.id}, ${other.id}, ${streamer.id}, 'gift')`,
    /row-level security|follows you/,
  );
}
