import type { AppRole } from "@/lib/permissions";
import type { StreamPlatform } from "@/lib/streaming";
import type { TagBadge } from "@/lib/tags";
import type { WornFrame } from "@/lib/frames";

export type StreamLink = {
  id: string;
  platform: StreamPlatform;
  url: string;
  position: number;
};

/** What a live stream is about, when the site can read it from the platform (connected Twitch). */
export type StreamStatus = {
  platform: string;
  title: string | null;
  game: string | null;
  viewers: number | null;
  thumbnail_url: string | null;
  started_at: string | null;
};

export type Profile = {
  id: string;
  username: string;
  display_name: string;
  bio: string;
  /** Custom profile CSS, only on the public profile and only while the member has the feature. */
  custom_css?: string;
  avatar_url: string | null;
  stream_url: string | null;
  is_live: boolean;
  /** Highest role, public copy of user_roles kept in sync by the database. */
  role?: AppRole;
  created_at: string;
  stream_links?: StreamLink[];
  /** Title, game and viewers of the current stream (live profiles from connected channels). */
  stream?: StreamStatus | null;
  /** The connected Twitch account: the Twitch link with this login is verified. */
  twitch?: { login: string } | null;
  /** The streamer tag this member shows next to their name. */
  shown_tag?: TagBadge | null;
  /** The avatar frame this member wears, if any. */
  frame?: WornFrame | null;
  /** The title this member shows on the flag under their avatar. */
  shown_title?: { name: string } | null;
  /** Shows the gold Legend badge (yearly plan, not hidden). */
  legend?: boolean;
  /** Featured on the home page and first among live streams (yearly plan). */
  featured?: boolean;
  /** IANA time zone the streamer plans streams in (e.g. America/New_York). */
  timezone?: string | null;
  /** Keywords (games, genres, style) viewers can find this streamer by. */
  search_tags?: string[];
  /** Stream calendar accent colour and tone (src/lib/schedule.ts). */
  schedule_accent?: string;
  schedule_tone?: string;
  /** This streamer's own fan badge (public profile and Streamers page). */
  tag?: (TagBadge & { profile_id: string }) | null;
};

export type Category = {
  id: string;
  name: string;
  slug: string;
  description: string;
  kind: "blog" | "forum";
  position: number;
};

export type Author =
  | (Pick<Profile, "display_name" | "username" | "avatar_url"> &
      Partial<
        Pick<
          Profile,
          | "bio"
          | "stream_links"
          | "role"
          | "is_live"
          | "shown_tag"
          | "frame"
          | "shown_title"
          | "legend"
        >
      >)
  | null;
export type Post = {
  id: string;
  author_id: string | null;
  category_id: string | null;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  cover_image_url: string | null;
  status: "draft" | "published" | "hidden";
  published_at: string | null;
  created_at: string;
  updated_at?: string;
  author?: Author;
  category?: Pick<Category, "name" | "slug"> | null;
  /** Number of hearts. */
  likes?: number;
};

export type Comment = {
  id: string;
  post_id: string;
  author_id: string;
  content: string;
  status: "visible" | "hidden";
  created_at: string;
  author?: Author;
};

export type Thread = {
  id: string;
  category_id: string | null;
  author_id: string | null;
  title: string;
  slug: string;
  body: string;
  /** archived: out of the lists and the sitemap, still readable, no new replies or votes. */
  status: "visible" | "hidden" | "archived";
  is_pinned: boolean;
  is_locked: boolean;
  /** The author deleted their account; the thread stays for the replies. */
  author_deleted?: boolean;
  created_at: string;
  updated_at: string;
  author?: Author;
  category?: Pick<Category, "name" | "slug"> | null;
  replies?: { count: number }[];
  /** Sum of +1 / −1 votes. */
  score?: number;
};

export type Reply = {
  id: string;
  thread_id: string;
  author_id: string;
  content: string;
  status: "visible" | "hidden";
  created_at: string;
  author?: Author;
  /** Sum of +1 / −1 votes (forum replies). */
  score?: number;
};

export type ReportTarget = {
  title: string | null;
  content: string;
  slug: string | null;
  status: "draft" | "published" | "visible" | "hidden";
};

export type Report = {
  id: string;
  reporter_id: string;
  target_type: "post" | "comment" | "thread" | "reply";
  target_id: string;
  reason: string;
  details: string;
  status: "open" | "resolved" | "dismissed";
  created_at: string;
  reporter?: Author;
  target?: ReportTarget | null;
};

export type SanctionKind = "warning" | "mute" | "ban";

/** An active mute (can read, can't write) or ban (can't sign in). No end date means for good. */
export type Restriction = { kind: "mute" | "ban"; expiresAt: string | null; reason: string };

export type Sanction = {
  id: string;
  user_id: string;
  kind: SanctionKind;
  reason: string;
  expires_at: string | null;
  created_at: string;
};

export type Account = {
  userId: string;
  profile: Profile;
  roles: AppRole[];
  restriction: Restriction | null;
};

export const deletedMemberName = "Deleted member";

export const authorName = (author: Author | undefined, deleted = false) =>
  author?.display_name ?? (deleted ? deletedMemberName : "Crystal Tavern Editorial");
