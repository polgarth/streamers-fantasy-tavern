// Avatar frames (drizzle/migrations/0013_avatar_frames.sql). The database
// decides who may give and wear frames; this file only helps show them.

export const frameBucket = "avatar-frames";

/** The frame a member wears, as embedded with their profile. */
export type WornFrame = {
  kind: "own" | "gift";
  effects: boolean;
  /** The effect the member chose for this frame; null or missing = the frame's own effect. */
  effect_choice?: string | null;
  /** The effect colour the member chose; null or missing = the frame's own (spark_color). */
  effect_color?: string | null;
  frame: FramePicture | null;
};

export const frameEffects = ["sparkles", "glitch", "lightning", "aurora", "smoke"] as const;
/**
 * sparkles: small stars around the frame. glitch: short film-style glitches,
 * green bands edged with neon in spark_color. lightning: bolts in spark_color
 * crawling around the frame at random moments. aurora: a neon glow behind the
 * whole frame, shimmering unevenly like the northern lights (plain CSS). smoke:
 * wisps rising off the sides and top only (never over the avatar).
 */
export type FrameEffect = (typeof frameEffects)[number];

/** The effect shown for a frame: the member's choice, else the frame's own, else sparkles. */
export function shownEffect(choice: string | null | undefined, own: string | undefined): FrameEffect {
  return frameEffects.find((name) => name === choice) ?? frameEffects.find((name) => name === own) ?? "sparkles";
}

/** A colour as the database stores it: #rrggbb, lower case. */
export const effectColourPattern = /^#[0-9a-f]{6}$/;

/** The effect colour shown: the member's choice when it's a valid colour, else the frame's own. */
export function shownColour(choice: string | null | undefined, own: string) {
  return choice && effectColourPattern.test(choice) ? choice : own;
}

export const effectNames: Record<FrameEffect, string> = { sparkles: "Sparkles", glitch: "Glitch", lightning: "Lightning", aurora: "Aurora", smoke: "Smoke" };

export type FramePicture = { full_path: string; simple_path: string; spark_color: string; hole: number; flag_path?: string | null; effect?: string };

/** A frame the signed-in member has (profile, Cosmetics). */
export type MyFrame = {
  grantId: string;
  kind: "own" | "gift";
  effects: boolean;
  /** The effect the member chose; null = the frame's own effect (picture.effect). */
  effectChoice: FrameEffect | null;
  /** The effect colour the member chose (#rrggbb); null = the frame's own (picture.spark_color). */
  effectColor: string | null;
  picture: FramePicture;
  from: { username: string; display_name: string } | null;
  receivedAt: string;
  /** False until the member has looked at their frames. */
  seen: boolean;
};

/** Streamer panel: frames to give, the limit and who has them. */
export type FrameGiving = {
  frames: { id: string; picture: FramePicture }[];
  sparkles: boolean;
  /** Administrators give frames without a limit. */
  unlimited: boolean;
  followers: number;
  limit: number;
  given: number;
  gifts: { grantId: string; frameId: string; username: string; display_name: string; avatar_url: string | null; given_at: string }[];
};

/** Admin panel: every frame and who it's assigned to. */
export type AdminFrame = FramePicture & {
  id: string;
  name: string;
  owners: { streamerId: string; username: string; display_name: string }[];
  /** Everyone who has this frame. */
  holders: { grantId: string; username: string; display_name: string; kind: "own" | "gift"; effects: boolean; from: string | null; worn: boolean }[];
};

/** How many frames a streamer may have given out: 10% of followers, rounded down, at least 1. Mirrors frame_gift_limit(). */
export function frameGiftLimit(followers: number) {
  return Math.max(1, Math.floor(followers / 10));
}

/** Public address of a frame picture: a site path ("/frames/…") or a file in the avatar-frames bucket. */
export function frameUrl(path: string) {
  if (/^(\/|blob:|https?:)/.test(path)) return path;
  const base = (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) ?? (typeof process === "undefined" ? undefined : process.env["SUPABASE_URL"]);
  return base ? `${base.replace(/\/+$/, "")}/storage/v1/object/public/${frameBucket}/${path.split("/").map(encodeURIComponent).join("/")}` : path;
}

/** The picture to show: streamers wear the full frame, viewers they gave it to wear the simpler one. */
export function framePath(worn: Pick<WornFrame, "kind"> & { frame: FramePicture }) {
  return worn.kind === "own" ? worn.frame.full_path : worn.frame.simple_path;
}

/**
 * Size of the frame picture relative to the avatar, so the avatar fills the
 * frame's transparent middle and tucks slightly under its inner edge.
 */
export function frameScale(hole: number) {
  return (1 / (2 * hole)) * 0.96;
}

/**
 * Finds the transparent middle of a frame picture: the radius (share of the
 * width) of the largest circle around the centre that is almost fully see-through.
 */
export function measureFrameHole(alpha: (x: number, y: number) => number, width: number, height: number) {
  const cx = width / 2, cy = height / 2;
  const step = Math.max(1, Math.round(width / 600));
  for (let r = Math.round(width * 0.1); r < width / 2; r += step) {
    for (let degree = 0; degree < 360; degree += 2) {
      const x = Math.round(cx + r * Math.cos((degree * Math.PI) / 180));
      const y = Math.round(cy + r * Math.sin((degree * Math.PI) / 180));
      if (alpha(x, y) > 40) return Math.round((r / width) * 1000) / 1000;
    }
  }
  return 0.5;
}

/**
 * Title flags: a picture flagHeight pixels high, with a square end on each
 * side (flagHeight × flagHeight) and a middle that stretches to fit the title.
 */
export const flagHeight = 160;
