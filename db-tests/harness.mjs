// Database test harness: every suite runs inside one transaction that is always
// rolled back, so tests can change anything without leaving a trace. Inside a
// suite, `as(userId)` switches to that member exactly as Supabase would (the
// `authenticated` role with their id in the JWT claims), so row level security,
// grants and triggers are what is being tested, not application code.

export class Rollback extends Error {}

export function createHarness(tx) {
  const results = [];

  async function as(userId, role = "authenticated") {
    await tx`reset role`;
    await tx`select set_config('request.jwt.claims', ${userId ? JSON.stringify({ sub: userId, role }) : ""}, true)`;
    await tx.unsafe(`set local role ${role}`);
  }

  async function asOwner() {
    await tx`reset role`;
  }

  /** Runs `work` in a savepoint so a failing statement doesn't end the transaction. */
  async function attempt(work) {
    await tx`savepoint step`;
    try {
      const value = await work();
      await tx`release savepoint step`;
      return { ok: true, value };
    } catch (error) {
      await tx`rollback to savepoint step`;
      return { ok: false, error };
    }
  }

  /** The statement must succeed; `check` (optional) gets its result and must not throw. */
  async function allows(name, work, check) {
    const outcome = await attempt(work);
    if (!outcome.ok)
      return results.push({
        name,
        pass: false,
        detail: `expected success, got: ${outcome.error.message}`,
      });
    try {
      if (check) await check(outcome.value);
      results.push({ name, pass: true });
    } catch (error) {
      results.push({ name, pass: false, detail: error.message });
    }
  }

  /** The statement must fail, and its message must match `pattern`. */
  async function blocks(name, work, pattern) {
    const outcome = await attempt(work);
    if (outcome.ok)
      return results.push({
        name,
        pass: false,
        detail: "expected it to be blocked, but it succeeded",
      });
    const message = outcome.error.message;
    results.push(
      pattern.test(message)
        ? { name, pass: true }
        : { name, pass: false, detail: `blocked with an unexpected message: ${message}` },
    );
  }

  /** A plain assertion on a query result. */
  async function expectValue(name, work, expected) {
    const outcome = await attempt(work);
    const actual = outcome.ok ? outcome.value : `error: ${outcome.error.message}`;
    const pass = JSON.stringify(actual) === JSON.stringify(expected);
    results.push(
      pass
        ? { name, pass }
        : {
            name,
            pass,
            detail: `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
          },
    );
  }

  return { tx, as, asOwner, allows, blocks, expectValue, results };
}

export function equal(actual, expected, label = "value") {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(
      `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}
