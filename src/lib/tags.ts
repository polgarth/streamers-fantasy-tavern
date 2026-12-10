import { z } from "zod";

/** How a tag appears next to a member's name. active_logo is null when the streamer's premium has ended. */
export type TagBadge = { name: string; active_logo: string | null };

/** A streamer the member follows. tagId is the streamer's id; tag is null if they have no tag. */
export type FollowedTag = {
  tagId: string;
  tag: { name: string; logo: string | null } | null;
  streamer: { username: string; display_name: string } | null;
  notify: boolean;
};

export type MyTags = {
  follows: FollowedTag[];
  shownTagId: string | null;
  /** The signed-in streamer's own tag, if they made one. */
  own: {
    name: string;
    logoPath: string | null;
    activeLogo: string | null;
    followers: number;
    notifyOn: number;
  } | null;
};

export const tagNameInput = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Use 2–20 characters")
    .max(20, "Use 2–20 characters")
    .regex(
      /^[\p{L}\p{N}][\p{L}\p{N} _.-]*$/u,
      "Use letters, numbers, spaces, dots, dashes or underscores",
    ),
});

export const tagLogoBucket = "tag-logos";

/** Public address of a logo stored in the tag-logos bucket. */
export function tagLogoUrl(path: string | null | undefined) {
  if (!path) return null;
  const base =
    (import.meta.env["VITE_SUPABASE_URL"] as string | undefined) ??
    (typeof process === "undefined" ? undefined : process.env["SUPABASE_URL"]);
  return base
    ? `${base.replace(/\/+$/, "")}/storage/v1/object/public/${tagLogoBucket}/${path.split("/").map(encodeURIComponent).join("/")}`
    : null;
}
