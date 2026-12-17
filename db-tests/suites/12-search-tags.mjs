import { people, setRole } from "../fixtures.mjs";

export const title = "Search tags";

export default async function ({ tx, as, asOwner, allows, blocks, expectValue }) {
  const { others } = await people(tx);
  const [streamer, creator, member] = others;
  await asOwner();
  await tx`update public.profiles set search_tags = '{}'`;
  await setRole(tx, streamer.id, "streamer");
  await setRole(tx, creator.id, "creator");
  await setRole(tx, member.id, "user");
  const save = (id, tags) =>
    tx`update public.profiles set search_tags = ${tags}::text[] where id = ${id}`;
  const saved = async (id) =>
    (
      await tx`select array_to_string(search_tags, ',') as tags from public.profiles where id = ${id}`
    )[0].tags;

  await as(streamer.id);
  await allows("a streamer can add search tags", () => save(streamer.id, ["FFVIII", "Cozy"]));
  await expectValue("…and they're saved", () => saved(streamer.id), "FFVIII,Cozy");
  await blocks(
    "more than 8 tags are refused",
    () => save(streamer.id, ["aa", "bb", "cc", "dd", "ee", "ff", "gg", "hh", "ii"]),
    /up to 8/,
  );
  await blocks(
    "the same tag twice is refused",
    () => save(streamer.id, ["Cozy", "cozy"]),
    /added once/,
  );
  await blocks(
    "markup in a tag is refused",
    () => save(streamer.id, ["<b>hi</b>"]),
    /2 to 30 letters/,
  );
  await blocks(
    "a tag over 30 characters is refused",
    () => save(streamer.id, ["a".repeat(31)]),
    /2 to 30 letters/,
  );
  await save(creator.id, ["Hacked"]);
  await asOwner();
  await expectValue("nobody can change someone else's tags", () => saved(creator.id), "");

  await as(creator.id);
  await allows("a content creator can add search tags", () => save(creator.id, ["Zelda"]));
  await as(member.id);
  await blocks(
    "a member without the rank can't add search tags",
    () => save(member.id, ["Zelda"]),
    /Only streamers and content creators/,
  );
}
