// Shared by the community server functions: database clients, error handling,
// permission checks, the columns each kind of content is read with, and
// cleaning text with the banned-words list.
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { slugify } from "@/lib/format";
import { createCensor, type Censor } from "@/lib/censor";
import type { Author, Comment, Post, Profile, Reply, Thread } from "@/lib/community-types";

function publicClient(url: string, key: string) {
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

export function client() {
  return publicClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!);
}

export function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export function required<T>(value: T | null, message = "The requested content was not found"): T {
  if (!value) throw new Error(message);
  return value;
}

// Embedded with every author: the tag they show next to their name, the avatar frame they wear and their title.
// Permission checks, repeated inside every privileged handler (RLS checks again).
export async function requireModerator(db: ReturnType<typeof client>, userId: string) {
  const { data, error } = await db.rpc("is_moderator", { _user_id: userId });
  fail(error);
  if (!data) throw new Error("Moderator access required");
}

export async function requireAdmin(db: ReturnType<typeof client>, userId: string) {
  const { data, error } = await db.rpc("has_role", { _user_id: userId, _role: "admin" });
  fail(error);
  if (!data) throw new Error("Administrator access required");
}

/** Streamers and administrators. */
export async function requireStreamer(
  db: ReturnType<typeof client>,
  userId: string,
  message = "Streamer access required",
) {
  const [streamer, admin] = await Promise.all([
    db.rpc("has_role", { _user_id: userId, _role: "streamer" }),
    db.rpc("has_role", { _user_id: userId, _role: "admin" }),
  ]);
  fail(streamer.error);
  fail(admin.error);
  if (!streamer.data && !admin.data) throw new Error(message);
}

const shownTag =
  "shown_tag:streamer_tags!profiles_shown_tag_id_fkey(name,active_logo),frame:frame_grants!profiles_worn_frame_id_fkey(kind,effects,effect_choice,effect_color,legendary,frame:avatar_frames(full_path,simple_path,spark_color,hole,flag_path,effect)),shown_title:titles!profiles_shown_title_id_fkey(name),legend";

export const postFields = `id,author_id,category_id,title,slug,excerpt,content,cover_image_url,status,published_at,created_at,likes:like_count,author:profiles(display_name,username,avatar_url,role,is_live,${shownTag}),category:categories(name,slug)`;

export const postDetailFields = `id,author_id,category_id,title,slug,excerpt,content,cover_image_url,status,published_at,created_at,updated_at,likes:like_count,author:profiles(display_name,username,avatar_url,role,is_live,${shownTag},bio,stream_links(id,platform,url,position)),category:categories(name,slug)`;

export const threadFields = `id,category_id,author_id,author_deleted,title,slug,body,status,is_pinned,is_locked,created_at,updated_at,score:thread_score,author:profiles(display_name,username,avatar_url,role,is_live,${shownTag}),category:categories(name,slug),replies(count)`;

export const profileFields = `id,username,display_name,bio,avatar_url,stream_url,is_live,role,created_at,timezone,${shownTag}`;

export const profileWithLinksFields = `${profileFields},search_tags,schedule_accent,schedule_tone,stream_links(id,platform,url,position),twitch:twitch_connections(login)`;

/** Title, game and viewers of a live stream, for live cards. */
export const streamStatusFields =
  "stream:stream_status(platform,title,game,viewers,thumbnail_url,started_at)";

export const messageFields = `id,author_id,content,status,created_at,author:profiles(display_name,username,avatar_url,role,is_live,${shownTag})`;

let censorCache: { censor: Censor; expires: number } | null = null;

/** After the banned-words list changes, the next request reads it again. */
export function forgetCensor() {
  censorCache = null;
}

export async function loadCensor(db: ReturnType<typeof client>) {
  if (censorCache && censorCache.expires > Date.now()) return censorCache.censor;
  const { data, error } = await db.from("banned_words").select("word");
  fail(error);
  const censor = createCensor((data ?? []).map((row) => row.word));
  censorCache = { censor, expires: Date.now() + 60_000 };
  return censor;
}

function cleanAuthor<T extends { author?: Author }>(censor: Censor, item: T): T {
  if (!item.author) return item;
  const author = { ...item.author, display_name: censor(item.author.display_name) };
  if (author.bio !== undefined) author.bio = censor(author.bio);
  return { ...item, author };
}

/** Readable slug from a title; adds a short suffix only when the plain one is taken. */
export async function insertWithSlug<T>(
  title: string,
  insert: (
    slug: string,
  ) => PromiseLike<{ data: T | null; error: { code?: string; message: string } | null }>,
): Promise<NonNullable<T>> {
  const base = slugify(title) || "story";
  for (const slug of [
    base,
    `${base}-${crypto.randomUUID().slice(0, 4)}`,
    `${base}-${crypto.randomUUID().slice(0, 8)}`,
  ]) {
    const { data, error } = await insert(slug);
    if (error?.code === "23505") continue;
    fail(error);
    return required(data) as NonNullable<T>;
  }
  throw new Error("Couldn't create a unique link for this title. Try a slightly different title.");
}

export const cleanPost =
  (censor: Censor) =>
  (post: Post): Post =>
    cleanAuthor(censor, {
      ...post,
      title: censor(post.title),
      excerpt: censor(post.excerpt),
      content: censor(post.content),
    });

export const cleanThread =
  (censor: Censor) =>
  (thread: Thread): Thread =>
    cleanAuthor(censor, { ...thread, title: censor(thread.title), body: censor(thread.body) });

export const cleanMessage =
  (censor: Censor) =>
  <T extends Comment | Reply>(message: T): T =>
    cleanAuthor(censor, { ...message, content: censor(message.content) });

export const cleanProfile =
  (censor: Censor) =>
  (profile: Profile): Profile => ({
    ...profile,
    display_name: censor(profile.display_name),
    bio: censor(profile.bio),
    ...(profile.search_tags
      ? { search_tags: profile.search_tags.filter((tag) => censor(tag) === tag) }
      : {}),
    ...(profile.stream?.title
      ? { stream: { ...profile.stream, title: censor(profile.stream.title) } }
      : {}),
  });

export function sortLinks(profile: Profile): Profile {
  return profile.stream_links
    ? {
        ...profile,
        stream_links: [...profile.stream_links].sort((a, b) => a.position - b.position),
      }
    : profile;
}

export type AuthedClient = ReturnType<typeof client>;
