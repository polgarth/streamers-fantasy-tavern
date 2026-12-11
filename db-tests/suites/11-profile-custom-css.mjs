import { people, setRole } from "../fixtures.mjs";

export const title = "Custom profile CSS";

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { admin, others } = await people(tx);
  const [member] = others;
  await setRole(tx, member.id, "user");
  await tx`delete from public.premium_periods where user_id = ${member.id}`;
  await asOwner();
  await tx`update public.profiles set custom_css = '' where id = ${member.id}`;
  const shown = async (id) =>
    (
      await tx`select public.active_custom_css(p) as css from public.profiles p where p.id = ${id}`
    )[0].css;

  await as(member.id);
  await blocks(
    "a member without the 3-month plan can't set custom CSS",
    () =>
      tx`update public.profiles set custom_css = '.pc-name { color: red }' where id = ${member.id}`,
    /3-month plan/,
  );
  await allows(
    "…but can always clear it",
    () => tx`update public.profiles set custom_css = '' where id = ${member.id}`,
  );

  await as(admin.id);
  await allows(
    "the administrator can set it (every feature)",
    () =>
      tx`update public.profiles set custom_css = '.pc-name { color: gold }' where id = ${admin.id}`,
  );
  await expectValue("…and visitors get it", () => shown(admin.id), ".pc-name { color: gold }");
  await blocks(
    "custom CSS is capped at 10,000 characters",
    () => tx`update public.profiles set custom_css = ${"a".repeat(10001)} where id = ${admin.id}`,
    /custom_css_length/,
  );

  await as(admin.id);
  await tx`select public.admin_grant_plan(${member.id}, 3::smallint, null)`;
  await as(member.id);
  await allows(
    "with the 3-month plan a member can set it",
    () =>
      tx`update public.profiles set custom_css = '.pc-bio { color: pink }' where id = ${member.id}`,
  );
  await asOwner();
  await tx`update public.premium_periods set starts_at = now() - interval '2 days', ends_at = now() - interval '1 day' where user_id = ${member.id}`;
  await expectValue("when the plan ends visitors no longer get it", () => shown(member.id), "");
}
