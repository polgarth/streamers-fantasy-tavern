export const streamPlatforms = [
  "twitch",
  "youtube",
  "tiktok",
  "kick",
  "facebook",
  "instagram",
  "trovo",
  "other",
] as const;
export type StreamPlatform = (typeof streamPlatforms)[number];

export const platformLabels: Record<StreamPlatform, string> = {
  twitch: "Twitch",
  youtube: "YouTube",
  tiktok: "TikTok",
  kick: "Kick",
  facebook: "Facebook",
  instagram: "Instagram",
  trovo: "Trovo",
  other: "Other",
};

const platformHosts: [StreamPlatform, string[]][] = [
  ["twitch", ["twitch.tv"]],
  ["youtube", ["youtube.com", "youtu.be"]],
  ["tiktok", ["tiktok.com"]],
  ["kick", ["kick.com"]],
  ["facebook", ["facebook.com", "fb.gg", "fb.watch"]],
  ["instagram", ["instagram.com"]],
  ["trovo", ["trovo.live"]],
];

function parse(url: string) {
  try {
    return new URL(url);
  } catch {
    return null;
  }
}

export function detectPlatform(url: string): StreamPlatform {
  const host = parse(url)?.hostname.toLowerCase();
  if (!host) return "other";
  for (const [platform, hosts] of platformHosts) {
    if (hosts.some((item) => host === item || host.endsWith(`.${item}`))) return platform;
  }
  return "other";
}

/** A preview image of the live broadcast, for platforms that publish one without an API key. */
export function streamThumbnail(url: string): string | null {
  const parsed = parse(url);
  if (!parsed) return null;
  const segments = parsed.pathname.split("/").filter(Boolean);
  const platform = detectPlatform(url);
  if (platform === "twitch") {
    const channel = segments[0]?.toLowerCase();
    return channel && /^[a-z0-9_]{3,25}$/.test(channel)
      ? `https://static-cdn.jtvnw.net/previews-ttv/live_user_${channel}-640x360.jpg`
      : null;
  }
  if (platform === "youtube") {
    const id = parsed.hostname.endsWith("youtu.be")
      ? segments[0]
      : (parsed.searchParams.get("v") ??
        (segments[0] === "live" || segments[0] === "shorts" ? segments[1] : undefined));
    return id && /^[\w-]{11}$/.test(id) ? `https://i.ytimg.com/vi/${id}/hqdefault_live.jpg` : null;
  }
  return null;
}

/** The Twitch channel name in a link (lower case), or null. */
export function twitchChannel(url: string): string | null {
  if (detectPlatform(url) !== "twitch") return null;
  const channel = parse(url)?.pathname.split("/").filter(Boolean)[0]?.toLowerCase();
  return channel && /^[a-z0-9_]{1,25}$/.test(channel) ? channel : null;
}

/** A link is verified when it points at the streamer's connected Twitch channel. */
export function isVerifiedLink(url: string, twitch: { login: string } | null | undefined) {
  return Boolean(twitch && twitchChannel(url) === twitch.login);
}
