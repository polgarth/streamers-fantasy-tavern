// Search tags: keywords streamers and creators add to their profile (games,
// genres, style) so viewers can find them on /streamers. Different spellings of
// the same game ("FF8", "ffviii", "Final Fantasy VIII") count as one tag.

export const maxSearchTags = 8;
export const searchTagMaxLength = 30;
/** Same rule as check_search_tags() in the database. */
export const searchTagPattern = /^[\p{L}\p{N}][\p{L}\p{N} '&+:.-]{1,29}$/u;

/** Ideas shown in the editor before other streamers' tags can be suggested. */
export const starterTags = [
  "Final Fantasy",
  "Zelda",
  "Fantasy",
  "JRPG",
  "Retro",
  "Cozy",
  "Speedruns",
  "MMO",
];

/** Every spelling on the right becomes the tag on the left. */
const spellings: Record<string, string[]> = {
  "Final Fantasy": ["ff"],
  "FFX-2": ["ffx2", "ff102", "finalfantasyx2", "finalfantasy102"],
  "FFXIII-2": ["ffxiii2", "ff132", "finalfantasyxiii2", "finalfantasy132"],
  "FF Tactics": ["fft", "finalfantasytactics"],
  Zelda: ["thelegendofzelda", "legendofzelda", "loz", "tloz"],
  "Breath of the Wild": ["botw", "zeldabotw", "zeldabreathofthewild"],
  "Tears of the Kingdom": ["totk", "zeldatotk", "zeldatearsofthekingdom"],
  "Ocarina of Time": ["oot", "zeldaoot", "zeldaocarinaoftime"],
  "The Witcher": ["witcher", "wiedzmin"],
  "The Witcher 3": ["witcher3", "wiedzmin3", "thewitcher3wildhunt", "witcher3wildhunt"],
  "Baldur's Gate 3": ["bg3", "baldursgateiii"],
  "World of Warcraft": ["wow"],
  "D&D": ["dnd", "dungeonsanddragons", "dungeonsndragons"],
  Cozy: ["cosy", "cozygames", "cosygames", "cozygaming"],
  Retro: ["retrogames", "retrogaming"],
  Speedruns: ["speedrun", "speedrunning", "speedrunner"],
};

const roman = "i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi".split(" ");
const finalFantasy = new RegExp(
  `^(?:finalfantasy|ff)(${[...roman, ...roman.map((_, index) => index + 1)].join("|")})(remake|rebirth|online)?$`,
);

/** Lower case without accents: "Wiedźmin" → "wiedzmin". */
function plain(text: string) {
  return text.toLowerCase().replace(/ł/g, "l").normalize("NFD").replace(/\p{M}/gu, "");
}

function compact(text: string) {
  return plain(text)
    .replace(/&/g, "n")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

const bySpelling = new Map(
  Object.entries(spellings).flatMap(([label, others]) =>
    [compact(label), ...others].map((spelling) => [spelling, label] as const),
  ),
);

function finalFantasyGame(text: string) {
  const match = finalFantasy.exec(text);
  if (!match) return null;
  const number = match[1]!;
  const index = /^\d/.test(number) ? Number(number) - 1 : roman.indexOf(number);
  return { number: index + 1, roman: roman[index]!, edition: match[2] ?? "" };
}

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** The tag as it's shown: one common name for every known spelling, otherwise what was typed. */
export function tagLabel(text: string) {
  const typed = text
    .replace(/^[#\s]+/, "")
    .replace(/\s+/g, " ")
    .trim();
  const spelling = compact(typed);
  const known = bySpelling.get(spelling);
  if (known) return known;
  const game = finalFantasyGame(spelling);
  if (game)
    return `FF${game.roman.toUpperCase()}${game.edition ? ` ${capital(game.edition)}` : ""}`;
  return typed;
}

/** What makes two tags the same, also used in links: /streamers?tag=ffviii */
export function tagKey(text: string) {
  return compact(tagLabel(text));
}

/** One label per tag, in the order given. */
export function uniqueTags(tags: string[]) {
  const byKey = new Map<string, string>();
  for (const tag of tags) {
    const label = tagLabel(tag);
    const key = tagKey(label);
    if (key && !byKey.has(key)) byKey.set(key, label);
  }
  return [...byKey.values()];
}

/** Everything a viewer may type to mean this tag. */
function tagSearchText(tag: string) {
  const label = tagLabel(tag);
  const spelling = compact(label);
  const game = finalFantasyGame(spelling);
  const other = game
    ? [
        `final fantasy ${game.roman} ${game.edition}`,
        `final fantasy ${game.number} ${game.edition}`,
        `ff${game.number}${game.edition}`,
        `ff ${game.number}`,
      ]
    : (spellings[label] ?? []);
  return [plain(label), spelling, ...other].join(" ");
}

/** True when every typed word fits the tag. */
export function tagMatches(tag: string, query: string) {
  const text = tagSearchText(tag);
  return plain(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => text.includes(word.replace(/^#/, "")));
}

export type TagCount = { key: string; label: string; count: number };

/** How many people use each tag, most used first. */
export function countTags(people: { search_tags?: string[] | null }[]): TagCount[] {
  const counts = new Map<string, TagCount>();
  for (const person of people)
    for (const label of uniqueTags(person.search_tags ?? [])) {
      const key = tagKey(label);
      const entry = counts.get(key);
      if (entry) entry.count += 1;
      else counts.set(key, { key, label, count: 1 });
    }
  return [...counts.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, "en", { sensitivity: "base" }),
  );
}

type Searchable = {
  display_name: string;
  username: string;
  bio?: string | null;
  tag?: { name: string } | null;
  search_tags?: string[] | null;
};

/** People who have every chosen tag and match the typed text. */
export function findPeople<T extends Searchable>(people: T[], query: string, keys: string[]): T[] {
  const words = plain(query)
    .split(/\s+/)
    .map((word) => word.replace(/^#/, ""))
    .filter(Boolean);
  const wholeTag = tagKey(query);
  // "FFVII" means that game, not FFVIII, whenever someone really has that tag.
  const exact =
    words.length > 0 &&
    people.some((person) => person.search_tags?.some((tag) => tagKey(tag) === wholeTag));
  return people.filter((person) => {
    const tags = person.search_tags ?? [];
    const own = new Set(tags.map(tagKey));
    if (!keys.every((key) => own.has(key))) return false;
    if (!words.length || (exact && own.has(wholeTag))) return true;
    const about = plain(
      [person.display_name, person.username, person.tag?.name ?? "", person.bio ?? ""].join(" "),
    );
    const text = exact ? about : [about, ...tags.map(tagSearchText)].join(" ");
    return words.every((word) => text.includes(word));
  });
}
