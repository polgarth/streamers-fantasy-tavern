// Picks existing accounts for a suite and, inside the rolled-back transaction,
// gives them the roles the suite needs. No accounts are ever created.

export async function people(tx) {
  const [admin] =
    await tx`select user_id as id from public.user_roles where role = 'admin' limit 1`;
  const others = await tx`
    select p.id, p.username from public.profiles p
    where not exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin')
    order by p.created_at limit 4`;
  if (!admin || others.length < 3)
    throw new Error("The database needs an admin and at least three other members");
  return { admin, others };
}

/** Gives a member exactly one role (as the database owner, inside the test transaction). */
export async function setRole(tx, userId, role) {
  await tx`reset role`;
  await tx`delete from public.user_roles where user_id = ${userId}`;
  await tx`insert into public.user_roles (user_id, role) values (${userId}, ${role})`;
}
