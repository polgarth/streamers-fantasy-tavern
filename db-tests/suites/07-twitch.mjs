import { people, setRole } from "../fixtures.mjs";

export const title = "Twitch connection";

const workerKey = "db-test-worker-key";
const twitchId = "900000001";

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { others } = await people(tx);
  const [streamer, member] = others;
  await setRole(tx, streamer.id, "streamer");
  await setRole(tx, member.id, "user");
  // A key for this test only (rolled back with everything else).
  await tx`insert into public.site_stats_ingest_keys (key_hash) values (encode(sha256(convert_to(${workerKey}, 'UTF8')), 'hex'))`;
  await tx`delete from public.twitch_connections where profile_id = ${streamer.id} or twitch_user_id = ${twitchId}`;
  await tx`delete from public.stream_links where profile_id = ${streamer.id}`;
  await tx`update public.profiles set is_live = false where id = ${streamer.id}`;

  await as(member.id);
  await blocks(
    "a member without the streamer role can't start connecting",
    () => tx`select public.create_oauth_state('twitch')`,
    /Only streamers/,
  );

  await as(streamer.id);
  let state;
  await allows("a streamer starts connecting", async () => {
    [{ create_oauth_state: state }] = await tx`select public.create_oauth_state('twitch')`;
  });

  await as(null, "anon");
  await blocks(
    "without the Worker's key nobody can connect an account",
    () =>
      tx`select public.twitch_connect('wrong', ${streamer.id}, ${state}, ${twitchId}, 'testchannel', 'TestChannel')`,
    /Not allowed/,
  );
  await blocks(
    "a code started by someone else doesn't work",
    () =>
      tx`select public.twitch_connect(${workerKey}, ${member.id}, ${state}, ${twitchId}, 'testchannel', 'TestChannel')`,
    /expired/,
  );
  await allows(
    "the Worker connects the account with the streamer's code",
    () =>
      tx`select public.twitch_connect(${workerKey}, ${streamer.id}, ${state}, ${twitchId}, 'TestChannel', 'TestChannel')`,
  );
  await blocks(
    "the same code can't be used twice",
    () =>
      tx`select public.twitch_connect(${workerKey}, ${streamer.id}, ${state}, ${twitchId}, 'testchannel', 'TestChannel')`,
    /expired/,
  );

  await as(member.id);
  await expectValue(
    "anyone can see which channel is connected",
    async () =>
      (await tx`select login from public.twitch_connections where profile_id = ${streamer.id}`)[0]
        ?.login,
    "testchannel",
  );
  await blocks(
    "but not the subscription ids",
    () => tx`select subscription_ids from public.twitch_connections`,
    /permission denied/,
  );
  await expectValue(
    "a Twitch link was added for the channel",
    async () =>
      (
        await tx`select url from public.stream_links where profile_id = ${streamer.id} and platform = 'twitch' and url ilike '%testchannel%'`
      ).length,
    1,
  );

  await as(null, "anon");
  await blocks(
    "without the key nobody can mark a stream live",
    () =>
      tx`select * from public.twitch_sync_streams('wrong', ${tx.json([{ twitch_user_id: twitchId, live: true }])})`,
    /Not allowed/,
  );
  await expectValue(
    "Twitch saying the stream started makes the streamer live and asks for notifications",
    async () =>
      (
        await tx`select * from public.twitch_sync_streams(${workerKey}, ${tx.json([{ twitch_user_id: twitchId, live: true, title: "Raid night", game: "Final Fantasy XIV", viewers: 42, thumbnail_url: "https://static-cdn.jtvnw.net/previews-ttv/live_user_testchannel-640x360.jpg" }])})`
      ).map((row) => row.profile_id),
    [streamer.id],
  );
  await expectValue(
    "the stream's title, game and viewers are public",
    async () => {
      const [row] =
        await tx`select title, game, viewers from public.stream_status where profile_id = ${streamer.id}`;
      return row && [row.title, row.game, row.viewers];
    },
    ["Raid night", "Final Fantasy XIV", 42],
  );
  await expectValue(
    "a second 'started' doesn't notify again",
    async () =>
      (
        await tx`select * from public.twitch_sync_streams(${workerKey}, ${tx.json([{ twitch_user_id: twitchId, live: true, viewers: 50 }])})`
      ).length,
    0,
  );
  await allows(
    "Twitch saying the stream ended…",
    () =>
      tx`select * from public.twitch_sync_streams(${workerKey}, ${tx.json([{ twitch_user_id: twitchId, live: false }])})`,
  );
  await asOwner();
  await expectValue(
    "…ends it on the Tavern and removes its details",
    async () => {
      const [profile] = await tx`select is_live from public.profiles where id = ${streamer.id}`;
      const status = await tx`select 1 from public.stream_status where profile_id = ${streamer.id}`;
      return [profile.is_live, status.length];
    },
    [false, 0],
  );

  await as(null, "anon");
  await blocks(
    "without the key nobody can send notifications for a streamer",
    () => tx`select * from public.claim_live_push_for('wrong', ${streamer.id})`,
    /Not allowed/,
  );
  await allows(
    "the Worker disconnects the account",
    () => tx`select public.twitch_disconnect(${workerKey}, ${streamer.id})`,
  );
  await asOwner();
  await expectValue(
    "…and it's gone",
    async () =>
      (await tx`select 1 from public.twitch_connections where profile_id = ${streamer.id}`).length,
    0,
  );
}
