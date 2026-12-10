import { equal } from "../harness.mjs";
import { people, setRole } from "../fixtures.mjs";

export const title = "Roles and profiles";

export default async function ({ tx, as, asOwner, allows, blocks }) {
  const { admin, others } = await people(tx);
  const [member, other] = others;
  await setRole(tx, member.id, "user");

  await as(member.id);
  await blocks(
    "a member can't make themselves an administrator",
    () => tx`insert into public.user_roles (user_id, role) values (${member.id}, 'admin')`,
    /row-level security|permission denied/,
  );
  await blocks(
    "a member can't use the role function",
    () => tx`select public.set_member_role(${member.id}, 'admin')`,
    /Administrator access required/,
  );
  await allows(
    "a member can't change someone else's profile (no rows touched)",
    () => tx`update public.profiles set bio = 'hacked' where id = ${other.id} returning id`,
    (rows) => equal(rows.length, 0, "rows changed"),
  );
  await allows(
    "a member can edit their own bio",
    () => tx`update public.profiles set bio = 'Hello' where id = ${member.id} returning bio`,
    (rows) => equal(rows[0]?.bio, "Hello"),
  );

  await as(null, "anon");
  await blocks(
    "a visitor can't write a profile",
    () => tx`update public.profiles set bio = 'x' where id = ${member.id}`,
    /permission denied/,
  );
  await blocks(
    "a visitor can't file a report",
    () =>
      tx`insert into public.reports (reporter_id, target_type, target_id, reason) values (${member.id}, 'thread', ${member.id}, 'Spam')`,
    /permission denied/,
  );

  await as(admin.id);
  await allows(
    "an administrator can make a member a moderator",
    () => tx`select public.set_member_role(${member.id}, 'moderator')`,
  );
  await asOwner();
  await allows(
    "…and the member then has exactly that role",
    () => tx`select role from public.user_roles where user_id = ${member.id}`,
    (rows) =>
      equal(
        rows.map((row) => row.role),
        ["moderator"],
      ),
  );
  await as(admin.id);
  await blocks(
    "an administrator can't remove their own admin role",
    () => tx`select public.set_member_role(${admin.id}, 'user')`,
    /Keep your own administrator role/,
  );
}
