import { people, setRole } from "../fixtures.mjs";

export const title = "Calendar look";

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { others } = await people(tx);
  const [streamer, other] = others;
  await setRole(tx, streamer.id, "streamer");
  await setRole(tx, other.id, "streamer");
  await asOwner();
  await tx`update public.profiles set schedule_accent = 'auto', schedule_tone = 'shade' where id in (${streamer.id}, ${other.id})`;
  const look = async (id) => {
    const [row] =
      await tx`select schedule_accent || '/' || schedule_tone as look from public.profiles where id = ${id}`;
    return row.look;
  };

  await as(streamer.id);
  await allows(
    "a streamer picks an accent colour and tone",
    () =>
      tx`update public.profiles set schedule_accent = 'crimson', schedule_tone = 'light' where id = ${streamer.id}`,
  );
  await expectValue("…and it's saved", () => look(streamer.id), "crimson/light");
  await blocks(
    "only the listed colours are accepted",
    () => tx`update public.profiles set schedule_accent = 'url(evil)' where id = ${streamer.id}`,
    /schedule_accent_choice/,
  );
  await blocks(
    "only the two tones are accepted",
    () => tx`update public.profiles set schedule_tone = 'neon' where id = ${streamer.id}`,
    /schedule_tone_choice/,
  );
  await tx`update public.profiles set schedule_accent = 'rose' where id = ${other.id}`;
  await asOwner();
  await expectValue(
    "nobody can change someone else's calendar",
    () => look(other.id),
    "auto/shade",
  );
}
