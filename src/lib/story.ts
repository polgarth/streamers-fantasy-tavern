// The people behind The Crystal Tavern, shown on /about and credited in the
// footer and on the home page. Edit the text here; no database involved.

export type StoryPerson = {
  name: string;
  /** Tavern username, if they have a profile here. */
  username?: string;
  description: string;
  link?: { label: string; url: string };
};

/** Where the idea for the Tavern came from. */
export const origin = {
  creator: "xpdomplays",
  creatorUsername: "xpdomplays",
  server: "The Crystal Council",
  /** Permanent Discord invite. */
  discordUrl: "https://discord.gg/ztebjMNkrv",
  thanks: [
    "The Crystal Tavern grew out of The Crystal Council, the Discord community of xpdomplays. The idea for this site was born there.",
    "Without xpdomplays and the people of The Crystal Council, The Crystal Tavern wouldn't exist. Thank you. If you enjoy the Tavern, come and say hello on the Discord.",
  ],
};

/** People who pushed us to build the Tavern. */
export const supporters: StoryPerson[] = [];
