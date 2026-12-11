import { equal } from "../harness.mjs";
import { people, setRole } from "../fixtures.mjs";

export const title = "Administrator plan and tier grants";

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { admin, others } = await people(tx);
  const [member, other] = others;
  await setRole(tx, member.id, "user");
  await setRole(tx, other.id, "user");
  await tx`delete from public.premium_periods where user_id in (${member.id}, ${other.id})`;
  const [frame] = await tx`select id from public.avatar_frames where for_role is null limit 1`;
  if (!frame) throw new Error("The database needs at least one frame");
  await tx`delete from public.frame_grants where frame_id = ${frame.id} and user_id in (${member.id}, ${other.id})`;
  const entitled = async (who, feature) =>
    (await tx`select public.has_entitlement(${who}, ${feature}) as ok`)[0].ok;

  await as(member.id);
  await blocks(
    "a member can't give themselves a plan",
    () => tx`select public.admin_grant_plan(${member.id}, 12::smallint, null)`,
    /Administrator access required/,
  );
  await blocks(
    "nobody can write plans directly",
    () =>
      tx`insert into public.premium_periods (user_id, term_months, ends_at, source) values (${member.id}, 12, now() + interval '1 year', 'manual')`,
    /permission denied|row-level security/,
  );

  await as(admin.id);
  const [{ admin_grant_plan: forGood }] =
    await tx`select public.admin_grant_plan(${member.id}, 12::smallint, null)`;
  // Pretend it was given yesterday, so ending it now really ends it inside this transaction.
  await asOwner();
  await tx`update public.premium_periods set starts_at = now() - interval '1 day' where id = ${forGood}`;
  await as(admin.id);
  await expectValue(
    "a yearly plan given for good unlocks yearly features",
    () => entitled(member.id, "legend_badge"),
    true,
  );
  await allows(
    "a plan can be given for a time",
    () => tx`select public.admin_grant_plan(${other.id}, 1::smallint, now() + interval '1 month')`,
  );
  await expectValue(
    "…a monthly plan unlocks monthly features",
    () => entitled(other.id, "profile_stats"),
    true,
  );
  await expectValue("…but not 3-month ones", () => entitled(other.id, "frame_effects"), false);
  await blocks(
    "only Monthly, 3 months or Yearly",
    () => tx`select public.admin_grant_plan(${other.id}, 6::smallint, null)`,
    /Choose Monthly/,
  );
  await allows("the administrator ends a plan", () => tx`select public.admin_end_plan(${forGood})`);
  await expectValue("…and its features stop", () => entitled(member.id, "legend_badge"), false);

  await asOwner();
  const [paid] =
    await tx`insert into public.premium_periods (user_id, term_months, ends_at, source) values (${member.id}, 3, now() + interval '3 months', 'payment') returning id`;
  await as(admin.id);
  await blocks(
    "paid plans can't be ended here",
    () => tx`select public.admin_end_plan(${paid.id})`,
    /No active plan given by an administrator/,
  );
  await asOwner();
  await tx`delete from public.premium_periods where id = ${paid.id}`;

  await as(admin.id);
  await allows(
    "a frame given from the 3-month tier has rare effects but not legendary ones",
    () =>
      tx`insert into public.frame_grants (frame_id, user_id, granted_by, kind, tier) values (${frame.id}, ${member.id}, ${admin.id}, 'gift', 3)
         returning effects, tier`,
    (rows) => {
      equal(rows[0].effects, true, "effects");
      equal(rows[0].tier, 3, "tier");
    },
  );
  await asOwner();
  await tx`update public.frame_grants set effect_choice = 'runes' where frame_id = ${frame.id} and user_id = ${member.id}`;
  await expectValue(
    "…so a legendary effect doesn't show on it",
    async () =>
      (
        await tx`select public.legendary(g.*) as l from public.frame_grants g where frame_id = ${frame.id} and user_id = ${member.id}`
      )[0].l,
    false,
  );
  await as(member.id);
  await blocks(
    "…and its wearer can't pick one",
    async () => {
      const [g] =
        await tx`select id from public.frame_grants where frame_id = ${frame.id} and user_id = ${member.id}`;
      return tx`select public.set_my_frame_effect(${g.id}, 'crystals')`;
    },
    /yearly plan/,
  );

  await as(admin.id);
  await allows(
    "a frame given from the yearly tier shows legendary effects",
    () =>
      tx`insert into public.frame_grants (frame_id, user_id, granted_by, kind, tier) values (${frame.id}, ${other.id}, ${admin.id}, 'gift', 12)
         returning effects`,
    (rows) => equal(rows[0].effects, true, "effects"),
  );
  await asOwner();
  await tx`update public.frame_grants set effect_choice = 'runes' where frame_id = ${frame.id} and user_id = ${other.id}`;
  await expectValue(
    "…and its legendary effect shows, though the member has no plan",
    async () =>
      (
        await tx`select public.legendary(g.*) as l from public.frame_grants g where frame_id = ${frame.id} and user_id = ${other.id}`
      )[0].l,
    true,
  );
  await as(admin.id);
  await allows(
    "a frame from the monthly tier has no effects",
    async () => {
      await tx`delete from public.frame_grants where frame_id = ${frame.id} and user_id = ${other.id}`;
      return tx`insert into public.frame_grants (frame_id, user_id, granted_by, kind, tier) values (${frame.id}, ${other.id}, ${admin.id}, 'gift', 1) returning effects`;
    },
    (rows) => equal(rows[0].effects, false, "effects"),
  );
}
