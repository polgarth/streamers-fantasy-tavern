// Landing pages for the game series The Crystal Tavern covers. Each hub matches a blog
// category slug and targets the searches players of that series make.

export type GameHub = {
  slug: string;
  name: string;
  /** Short name used inside sentences, e.g. "Zelda". */
  shortName: string;
  title: string;
  heading: string;
  description: string;
  intro: string[];
  topics: string[];
  /** Words that tie a forum thread to this series. */
  keywords: string[];
};

export const gameHubs: GameHub[] = [
  {
    slug: "final-fantasy",
    name: "Final Fantasy",
    shortName: "Final Fantasy",
    title: "Final Fantasy Guides, Stories & Streamers",
    heading: "Final Fantasy guides, stories and streamers",
    description:
      "Final Fantasy guides, lore deep dives and live streamers, from the classics to FF7 Rebirth, FFXIV and FFXVI. Join the Crystal Tavern community.",
    intro: [
      "Final Fantasy has reinvented itself with almost every entry since 1987: new worlds, new battle systems and new casts, held together by crystals, chocobos, summons and a party that refuses to give up.",
      "At The Crystal Tavern, streamers and players share what they learned along the way: builds and job setups, boss strategies, story theories and memories of the first time a soundtrack stopped them in their tracks. Read the guides, join the discussion in the forum or catch someone playing live.",
    ],
    topics: [
      "Final Fantasy VII Remake & Rebirth",
      "Final Fantasy XIV raids and jobs",
      "Final Fantasy XVI",
      "Pixel Remaster classics",
      "Materia, jobs and builds",
      "Lore and story theories",
    ],
    keywords: [
      "final fantasy",
      "ffvii",
      "ff7",
      "ffxiv",
      "ff14",
      "ffxvi",
      "ff16",
      "chocobo",
      "materia",
      "rebirth",
    ],
  },
  {
    slug: "zelda",
    name: "The Legend of Zelda",
    shortName: "Zelda",
    title: "Zelda Guides, Stories & Streamers",
    heading: "The Legend of Zelda guides, stories and streamers",
    description:
      "The Legend of Zelda guides, theories and live streamers, from Ocarina of Time to Breath of the Wild and Tears of the Kingdom. Explore Hyrule with The Crystal Tavern.",
    intro: [
      "Since 1986, The Legend of Zelda has sent players into Hyrule to find their own way: through dungeons and puzzles, across open fields and up to the sky islands.",
      "The Crystal Tavern collects the community's best routes, shrine and dungeon tips, timeline theories and speedrun stories, written by people who stream these games. Read a guide, ask the forum for help or watch someone explore live.",
    ],
    topics: [
      "Tears of the Kingdom",
      "Breath of the Wild",
      "Echoes of Wisdom",
      "Ocarina of Time and the classics",
      "Shrines, Koroks and dungeons",
      "Timeline and lore theories",
    ],
    keywords: [
      "zelda",
      "hyrule",
      "link",
      "tears of the kingdom",
      "totk",
      "breath of the wild",
      "botw",
      "ocarina",
      "ganon",
      "korok",
    ],
  },
  {
    slug: "fantasy-realms",
    name: "Fantasy Realms",
    shortName: "fantasy RPG",
    title: "Fantasy RPG Guides, Stories & Streamers",
    heading: "Fantasy RPG guides, stories and streamers",
    description:
      "Guides, stories and live streamers for fantasy RPGs beyond Final Fantasy and Zelda: dragons, dungeon crawls and worlds worth getting lost in.",
    intro: [
      "Not every adventure carries a crystal or a Triforce. Fantasy Realms covers the other worlds our streamers love: sprawling RPGs, dungeon crawlers and the indie gems that deserve a bigger audience.",
      "Find recommendations, first impressions and long-form stories, then meet the streamers who play them.",
    ],
    topics: [
      "Fantasy RPG recommendations",
      "Dungeon crawlers",
      "Indie fantasy games",
      "Co-op adventures",
    ],
    keywords: ["rpg", "dragon", "dungeon", "fantasy"],
  },
];

export function findGameHub(slug: string) {
  return gameHubs.find((hub) => hub.slug === slug) ?? null;
}
