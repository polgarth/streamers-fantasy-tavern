import { equal } from "../harness.mjs";
import { people, setRole } from "../fixtures.mjs";

export const title = "Polls";

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { admin, others } = await people(tx);
  const [streamer, voter, second] = others;
  await setRole(tx, streamer.id, "streamer");
  await setRole(tx, voter.id, "user");
  await setRole(tx, second.id, "user");
  await tx`delete from public.premium_periods where user_id in ${tx(others.map((o) => o.id))}`;
  await tx`delete from public.user_sanctions where user_id in ${tx(others.map((o) => o.id))}`;
  await tx`delete from public.polls where author_id = ${streamer.id}`;

  const create = async (over = {}) => {
    const p = {
      question: "Which game next?",
      options: ["FFVIII", "Zelda"],
      multiple: false,
      custom: false,
      anonymous: false,
      starts: null,
      ends: new Date(Date.now() + 3_600_000),
      ...over,
    };
    const [row] = await tx`select public.create_poll(${p.question}, null, ${p.options}::text[],
      ${p.multiple}, ${p.custom}, ${p.anonymous}, ${p.starts}, ${p.ends}) as id`;
    return row.id;
  };
  const optionIds = async (poll) =>
    (await tx`select id from public.poll_options where poll_id = ${poll} order by position`).map(
      (row) => row.id,
    );
  const vote = (poll, options, custom = null) =>
    tx`select public.cast_poll_vote(${poll}, ${options}::uuid[], ${custom})`;
  const plan = async (months) => {
    await asOwner();
    await tx`delete from public.premium_periods where user_id = ${streamer.id}`;
    await tx`insert into public.premium_periods (user_id, term_months, ends_at, source)
      values (${streamer.id}, ${months}, now() + interval '30 days', 'manual')`;
    await as(streamer.id);
  };
  // now() stands still inside the test transaction, so polls are moved instead.
  const finish = async (poll) => {
    await asOwner();
    await tx`update public.polls set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 minute' where id = ${poll}`;
  };

  // Who may create polls
  await as(voter.id);
  await blocks("an ordinary member can't create a poll", () => create(), /3-month plan/);
  await as(streamer.id);
  await blocks("a streamer on the free plan can't", () => create(), /3-month plan/);
  await plan(1);
  await blocks("nor with the monthly plan", () => create(), /3-month plan/);
  await plan(3);
  await allows("a streamer with the 3-month plan can", () => create());
  await blocks(
    "polls can't be inserted directly",
    () =>
      tx`insert into public.polls (author_id, question, ends_at, official) values (${streamer.id}, 'Direct?', now() + interval '1 day', true)`,
    /permission denied/,
  );
  await blocks(
    "two different answers are needed",
    () => create({ options: ["A", " "] }),
    /2 to 10/,
  );
  await blocks("answers can't repeat", () => create({ options: ["Yes", "yes "] }), /added once/);
  await blocks(
    "a poll can't end before it starts",
    () => create({ ends: new Date(Date.now() - 1000) }),
    /at least 5 minutes/,
  );
  await blocks(
    "nor last longer than 90 days",
    () => create({ ends: new Date(Date.now() + 100 * 86_400_000) }),
    /up to 90 days/,
  );
  for (let n = 0; n < 4; n++) await create();
  await blocks("at most 5 open polls at once", () => create(), /up to 5 polls/);
  await asOwner();
  await tx`delete from public.polls where author_id = ${streamer.id}`;

  await setRole(tx, second.id, "moderator");
  await as(second.id);
  const official = await create({ question: "Tavern event?" });
  await expectValue(
    "a moderator's poll is the Tavern's",
    async () => (await tx`select official from public.polls where id = ${official}`)[0].official,
    true,
  );
  await as(admin.id);
  await allows("an administrator can create polls", () => create());
  await setRole(tx, second.id, "user");

  // Voting, one answer
  await as(streamer.id);
  const single = await create();
  await expectValue(
    "a streamer's poll isn't official",
    async () => (await tx`select official from public.polls where id = ${single}`)[0].official,
    false,
  );
  const [first, other] = await optionIds(single);
  await as(null, "anon");
  await expectValue(
    "visitors see an open poll and its answers",
    async () => (await optionIds(single)).length,
    2,
  );
  await blocks("visitors can't vote", () => vote(single, [first]), /permission denied/);
  await as(voter.id);
  await blocks("a vote needs an answer", () => vote(single, []), /Choose an answer/);
  await blocks("one answer only", () => vote(single, [first, other]), /Choose one answer/);
  await blocks(
    "no own answer unless allowed",
    () => vote(single, [], "Chrono"),
    /your own answers/,
  );
  await blocks(
    "answers of another poll don't count",
    async () => vote(single, [(await optionIds(official))[0]]),
    /was removed/,
  );
  await blocks(
    "votes can't be inserted directly",
    () =>
      tx`insert into public.poll_votes (poll_id, option_id, user_id) values (${single}, ${first}, ${voter.id})`,
    /permission denied/,
  );
  await allows("a member votes", () => vote(single, [first]));
  await allows("…and can change their mind", () => vote(single, [other]));
  await expectValue(
    "which replaces the first vote",
    async () =>
      (await tx`select option_id from public.poll_votes where poll_id = ${single}`).map(
        (r) => r.option_id,
      ),
    [other],
  );
  await as(streamer.id);
  await expectValue(
    "not even the author sees results while it runs",
    async () => [
      (await tx`select * from public.poll_results(${[single]}::uuid[])`).length,
      (await tx`select * from public.poll_voters(${single})`).length,
      (await tx`select * from public.poll_votes where poll_id = ${single}`).length,
    ],
    [0, 0, 0],
  );
  await expectValue(
    "but everyone sees how many voted",
    async () =>
      (await tx`select voters from public.poll_voter_counts(${[single]}::uuid[])`)[0].voters,
    1,
  );

  await finish(single);
  await as(voter.id);
  await blocks("no votes after the end", () => vote(single, [first]), /has ended/);
  await as(null, "anon");
  await expectValue(
    "after the end visitors see the result",
    async () => {
      const rows = await tx`select * from public.poll_results(${[single]}::uuid[])`;
      return [first, other].map((id) => rows.find((row) => row.option_id === id)?.votes);
    },
    [0, 1],
  );
  await blocks(
    "but not who voted",
    () => tx`select * from public.poll_voters(${single})`,
    /permission denied/,
  );
  await as(second.id);
  await expectValue(
    "signed-in members see who voted",
    async () =>
      (await tx`select username from public.poll_voters(${single})`).map((r) => r.username),
    [voter.username],
  );

  // Several answers, own answers, anonymous
  await as(streamer.id);
  const open = await create({ multiple: true, custom: true, anonymous: true });
  const [a, b] = await optionIds(open);
  await as(voter.id);
  await allows("several answers and an own one", () => vote(open, [a, b], "  Chrono   Trigger "));
  await as(second.id);
  await allows("the same own answer is shared", () => vote(open, [], "chrono trigger"));
  const custom = async () =>
    (await tx`select label from public.poll_options where poll_id = ${open} and custom`).map(
      (r) => r.label,
    );
  await expectValue("so it's listed once", custom, ["Chrono Trigger"]);
  await vote(open, [a]);
  await as(voter.id);
  await vote(open, [b]);
  await expectValue("an own answer nobody picks goes away", custom, []);
  await vote(open, [], "Rude answer");
  const [rude] = await tx`select id from public.poll_options where poll_id = ${open} and custom`;
  await blocks(
    "other members can't remove answers",
    () => tx`select public.remove_poll_answer(${rude.id})`,
    /can't remove/,
  );
  await as(streamer.id);
  await blocks(
    "the author can't remove their own listed answers",
    () => tx`select public.remove_poll_answer(${a})`,
    /can't remove/,
  );
  await allows(
    "but can remove one a member added",
    () => tx`select public.remove_poll_answer(${rude.id})`,
  );

  await finish(open);
  for (const [who, id] of [
    ["the author", streamer.id],
    ["an administrator", admin.id],
    ["a member", second.id],
  ]) {
    await as(id);
    await expectValue(
      `an anonymous poll never shows voters to ${who}`,
      async () => [
        (await tx`select * from public.poll_voters(${open})`).length,
        (await tx`select * from public.poll_votes where poll_id = ${open} and user_id <> ${id}`)
          .length,
      ],
      [0, 0],
    );
  }
  await as(second.id);
  await expectValue(
    "members still see their own choice",
    async () =>
      (await tx`select option_id from public.poll_votes where poll_id = ${open}`)[0].option_id,
    a,
  );

  // Planned polls, ending early, deleting
  await as(streamer.id);
  const planned = await create({
    starts: new Date(Date.now() + 3_600_000),
    ends: new Date(Date.now() + 7_200_000),
  });
  await as(voter.id);
  await expectValue(
    "a planned poll is hidden from others",
    async () => [
      (await tx`select id from public.polls where id = ${planned}`).length,
      (await optionIds(planned)).length,
    ],
    [0, 0],
  );
  await blocks("and takes no votes yet", () => vote(planned, []), /isn't open/);
  await as(streamer.id);
  const running = await create();
  await asOwner();
  await tx`update public.polls set starts_at = now() - interval '1 hour' where id = ${running}`;
  await as(voter.id);
  await blocks(
    "others can't end a poll",
    () => tx`select public.end_poll(${running})`,
    /isn't yours/,
  );
  await allows(
    "or delete it (no rows touched)",
    () => tx`delete from public.polls where id = ${running} returning id`,
    (rows) => equal(rows.length, 0, "rows"),
  );
  await as(streamer.id);
  await allows("the author can end it early", () => tx`select public.end_poll(${running})`);
  await as(admin.id);
  await allows(
    "staff can delete anyone's poll",
    () => tx`delete from public.polls where id = ${running} returning id`,
    (rows) => equal(rows.length, 1, "rows"),
  );

  // Restricted accounts
  await as(streamer.id);
  const last = await create();
  const [choice] = await optionIds(last);
  await asOwner();
  await tx`select set_config('request.jwt.claims', '', true)`;
  await tx`insert into public.user_sanctions (user_id, moderator_id, kind, reason, expires_at)
    values (${voter.id}, ${admin.id}, 'mute', 'test mute', now() + interval '2 days')`;
  await as(voter.id);
  await blocks("a muted member can't vote", () => vote(last, [choice]), /restricted/);
}
