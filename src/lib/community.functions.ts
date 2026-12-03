import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { notFound } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { bannedWordInput, liveStatusInput, messageInput, postInput, profileSchema, streamLinksInput, threadInput } from "@/lib/validation";
import { slugify } from "@/lib/format";
import { createCensor, type Censor } from "@/lib/censor";
import { detectPlatform, platformLabels } from "@/lib/streaming";
import { sendPush, type PushResult, type VapidKeys } from "@/lib/web-push";
import { privacyEmail } from "@/lib/legal";
import { findGameHub } from "@/lib/games";
import type { Account, Author, Category, Comment, Post, Profile, Reply, Report, ReportTarget, Sanction, Thread } from "@/lib/community-types";
import type { AppRole } from "@/lib/permissions";
import { recordProfileVisit, statsEnv, type NitroRequest } from "@/lib/visit-tracking";
import { isPremiumFeature, type PremiumFeature, type PremiumTerm } from "@/lib/premium";
import { isTimeZone, type StreamEvent, type StreamSchedule, type StreamSlot } from "@/lib/schedule";
import { tagLogoBucket, tagNameInput, type FollowedTag, type MyTags } from "@/lib/tags";
import { imageMimeTypes, readImageInfo, tagLogoProblem, tagLogoRules } from "@/lib/image-check";

function publicClient(url: string, key: string) {
  return createClient<Database>(url, key, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
  });
}

function client() {
  return publicClient(process.env["SUPABASE_URL"]!, process.env["SUPABASE_PUBLISHABLE_KEY"]!);
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

function required<T>(value: T | null, message = "The requested content was not found"): T {
  if (!value) throw new Error(message);
  return value;
}

// Embedded with every author: the tag they show next to their name.
const shownTag = "shown_tag:streamer_tags!profiles_shown_tag_id_fkey(name,active_logo)";
const postFields = `id,author_id,category_id,title,slug,excerpt,content,cover_image_url,status,published_at,created_at,likes:like_count,author:profiles(display_name,username,avatar_url,role,is_live,${shownTag}),category:categories(name,slug)`;
const postDetailFields = `id,author_id,category_id,title,slug,excerpt,content,cover_image_url,status,published_at,created_at,updated_at,likes:like_count,author:profiles(display_name,username,avatar_url,role,is_live,${shownTag},bio,stream_links(id,platform,url,position)),category:categories(name,slug)`;
const threadFields = `id,category_id,author_id,author_deleted,title,slug,body,status,is_pinned,is_locked,created_at,updated_at,score:thread_score,author:profiles(display_name,username,avatar_url,role,is_live,${shownTag}),category:categories(name,slug),replies(count)`;
const profileFields = `id,username,display_name,bio,avatar_url,stream_url,is_live,role,created_at,timezone,${shownTag}`;
const profileWithLinksFields = `${profileFields},stream_links(id,platform,url,position)`;
const messageFields = `id,author_id,content,status,created_at,author:profiles(display_name,username,avatar_url,role,is_live,${shownTag})`;

let censorCache: { censor: Censor; expires: number } | null = null;

async function loadCensor(db: ReturnType<typeof client>) {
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
async function insertWithSlug<T>(title: string, insert: (slug: string) => PromiseLike<{ data: T | null; error: { code?: string; message: string } | null }>): Promise<NonNullable<T>> {
  const base = slugify(title) || "story";
  for (const slug of [base, `${base}-${crypto.randomUUID().slice(0, 4)}`, `${base}-${crypto.randomUUID().slice(0, 8)}`]) {
    const { data, error } = await insert(slug);
    if (error?.code === "23505") continue;
    fail(error);
    return required(data) as NonNullable<T>;
  }
  throw new Error("Couldn't create a unique link for this title. Try a slightly different title.");
}
const cleanPost = (censor: Censor) => (post: Post): Post => cleanAuthor(censor, { ...post, title: censor(post.title), excerpt: censor(post.excerpt), content: censor(post.content) });
const cleanThread = (censor: Censor) => (thread: Thread): Thread => cleanAuthor(censor, { ...thread, title: censor(thread.title), body: censor(thread.body) });
const cleanMessage = (censor: Censor) => <T extends Comment | Reply>(message: T): T => cleanAuthor(censor, { ...message, content: censor(message.content) });
const cleanProfile = (censor: Censor) => (profile: Profile): Profile => ({ ...profile, display_name: censor(profile.display_name), bio: censor(profile.bio) });

function sortLinks(profile: Profile): Profile {
  return profile.stream_links ? { ...profile, stream_links: [...profile.stream_links].sort((a, b) => a.position - b.position) } : profile;
}

export const getCommunityHome = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const now = new Date().toISOString();
  const [posts, threads, categories, live, censor] = await Promise.all([
    db.from("posts").select(postFields).eq("status", "published").lte("published_at", now).order("published_at", { ascending: false }).limit(3),
    db.from("threads").select(threadFields).eq("status", "visible").order("is_pinned", { ascending: false }).order("updated_at", { ascending: false }).limit(4),
    db.from("categories").select("*").order("position"),
    db.from("profiles").select(profileFields).eq("is_live", true).limit(4),
    loadCensor(db),
  ]);
  fail(posts.error); fail(threads.error); fail(categories.error); fail(live.error);
  return {
    posts: ((posts.data ?? []) as unknown as Post[]).map(cleanPost(censor)),
    threads: ((threads.data ?? []) as unknown as Thread[]).map(cleanThread(censor)),
    categories: (categories.data ?? []) as Category[],
    live: ((live.data ?? []) as Profile[]).map(cleanProfile(censor)),
  };
});

export const getLiveStreams = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const [{ data, error }, censor] = await Promise.all([
    db.from("profiles").select(profileWithLinksFields).eq("is_live", true).order("updated_at", { ascending: false }),
    loadCensor(db),
  ]);
  fail(error);
  return { live: ((data ?? []) as unknown as Profile[]).map(sortLinks).map(cleanProfile(censor)) };
});

export const getBlogPosts = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const [{ data, error }, categories, censor] = await Promise.all([
    db.from("posts").select(postFields).eq("status", "published").lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }),
    db.from("categories").select("*").eq("kind", "blog").order("position"),
    loadCensor(db),
  ]);
  fail(error); fail(categories.error);
  return { posts: ((data ?? []) as unknown as Post[]).map(cleanPost(censor)), categories: (categories.data ?? []) as Category[] };
});

export const getPost = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(100) }))
  .handler(async ({ data: input }) => {
    const db = client();
    const now = new Date().toISOString();
    const [{ data, error }, censor] = await Promise.all([
      db.from("posts").select(postDetailFields).eq("slug", input.slug).eq("status", "published").lte("published_at", now).maybeSingle(),
      loadCensor(db),
    ]);
    fail(error);
    if (!data) throw notFound();
    const post = data;
    const related = await db.from("posts").select(postFields).eq("status", "published").lte("published_at", now).neq("id", post.id)
      .eq("category_id", post.category_id ?? "00000000-0000-0000-0000-000000000000").order("published_at", { ascending: false }).limit(3);
    fail(related.error);
    const comments = await db.from("comments").select(`post_id,${messageFields}`).eq("post_id", post.id).eq("status", "visible").order("created_at");
    fail(comments.error);
    const detail = post as unknown as Post;
    if (detail.author?.stream_links) detail.author.stream_links.sort((a, b) => a.position - b.position);
    return {
      post: cleanPost(censor)(detail),
      comments: ((comments.data ?? []) as unknown as Comment[]).map(cleanMessage(censor)),
      related: ((related.data ?? []) as unknown as Post[]).map(cleanPost(censor)),
    };
  });

export const getGameHub = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(60) }))
  .handler(async ({ data: input }) => {
    const hub = required(findGameHub(input.slug), "This game hub doesn't exist");
    const db = client();
    const now = new Date().toISOString();
    const { data: category, error: categoryError } = await db.from("categories").select("*").eq("kind", "blog").eq("slug", hub.slug).maybeSingle();
    fail(categoryError);
    const keywordFilter = hub.keywords.map((word) => `title.ilike.%${word.replace(/[%,()]/g, "")}%`).join(",");
    const [posts, threads, live, censor] = await Promise.all([
      category
        ? db.from("posts").select(postFields).eq("status", "published").lte("published_at", now).eq("category_id", category.id).order("published_at", { ascending: false }).limit(12)
        : Promise.resolve({ data: [], error: null }),
      db.from("threads").select(threadFields).eq("status", "visible").or(keywordFilter).order("updated_at", { ascending: false }).limit(6),
      db.from("profiles").select(profileFields).eq("is_live", true).limit(4),
      loadCensor(db),
    ]);
    fail(posts.error); fail(threads.error); fail(live.error);
    return {
      posts: ((posts.data ?? []) as unknown as Post[]).map(cleanPost(censor)),
      threads: ((threads.data ?? []) as unknown as Thread[]).map(cleanThread(censor)),
      live: ((live.data ?? []) as Profile[]).map(cleanProfile(censor)),
    };
  });

export const getSitemapData = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const [posts, threads, streamers] = await Promise.all([
    db.from("posts").select("slug,published_at,updated_at,author:profiles(username)").eq("status", "published").lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }).limit(5000),
    db.from("threads").select("slug,updated_at").eq("status", "visible").order("updated_at", { ascending: false }).limit(5000),
    db.from("profiles").select("username,updated_at,stream_links!inner(id)").limit(5000),
  ]);
  fail(posts.error); fail(threads.error); fail(streamers.error);
  const postRows = (posts.data ?? []) as unknown as { slug: string; published_at: string; updated_at: string; author: { username: string } | null }[];
  const members = new Map<string, string | null>();
  for (const row of streamers.data ?? []) members.set(row.username, row.updated_at);
  for (const row of postRows) if (row.author && !members.has(row.author.username)) members.set(row.author.username, null);
  return {
    posts: postRows.map((row) => ({ slug: row.slug, lastmod: row.updated_at > row.published_at ? row.updated_at : row.published_at })),
    threads: (threads.data ?? []).map((row) => ({ slug: row.slug, lastmod: row.updated_at })),
    members: [...members].map(([username, lastmod]) => ({ username, lastmod })),
  };
});

export const getForum = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const [threads, categories, censor] = await Promise.all([
    db.from("threads").select(threadFields).eq("status", "visible").order("is_pinned", { ascending: false }).order("updated_at", { ascending: false }),
    db.from("categories").select("*").eq("kind", "forum").order("position"),
    loadCensor(db),
  ]);
  fail(threads.error); fail(categories.error);
  return { threads: ((threads.data ?? []) as unknown as Thread[]).map(cleanThread(censor)), categories: (categories.data ?? []) as Category[] };
});

export const getThread = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(120) }))
  .handler(async ({ data: input }) => {
    const db = client();
    const [{ data, error }, censor] = await Promise.all([
      db.from("threads").select(threadFields).eq("slug", input.slug).eq("status", "visible").maybeSingle(),
      loadCensor(db),
    ]);
    fail(error);
    if (!data) throw notFound();
    const thread = data;
    const replies = await db.from("replies").select(`thread_id,${messageFields},score:reply_score`).eq("thread_id", thread.id).eq("status", "visible").order("created_at");
    fail(replies.error);
    return { thread: cleanThread(censor)(thread as unknown as Thread), replies: ((replies.data ?? []) as unknown as Reply[]).map(cleanMessage(censor)) };
  });

export const getPublicProfile = createServerFn({ method: "GET" })
  .inputValidator(z.object({ username: z.string().min(3).max(30) }))
  .handler(async ({ data: input }) => {
    const db = client();
    const [{ data, error }, censor] = await Promise.all([
      db.from("profiles").select(`${profileWithLinksFields},tag:streamer_tags!streamer_tags_profile_id_fkey(profile_id,name,active_logo)`).eq("username", input.username).maybeSingle(),
      loadCensor(db),
    ]);
    fail(error);
    if (!data) throw notFound();
    const profile = data as unknown as Profile;
    const [posts, threads, schedule] = await Promise.all([
      db.from("posts").select(postFields).eq("author_id", profile.id).eq("status", "published").lte("published_at", new Date().toISOString()).order("published_at", { ascending: false }),
      db.from("threads").select(threadFields).eq("author_id", profile.id).eq("status", "visible").order("updated_at", { ascending: false }),
      loadSchedule(db, profile.id, profile.timezone ?? null, censor),
    ]);
    return {
      profile: cleanProfile(censor)(sortLinks(profile)),
      schedule,
      posts: ((posts.data ?? []) as unknown as Post[]).map(cleanPost(censor)),
      threads: ((threads.data ?? []) as unknown as Thread[]).map(cleanThread(censor)),
    };
  });

export const getMyAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Account> => {
    const [{ data: profile, error }, roles] = await Promise.all([
      context.supabase.from("profiles").select(profileWithLinksFields).eq("id", context.userId).single(),
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
    ]);
    fail(error); fail(roles.error);
    return { userId: context.userId, profile: sortLinks(required(profile) as unknown as Profile), roles: (roles.data ?? []).map((row) => row.role) };
  });

/** Everything the database holds about the signed-in member (GDPR access and portability). */
export const exportMyData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase;
    const id = context.userId;
    const [profile, roles, streamLinks, posts, comments, threads, replies, reports, premium, profileVisits, ownTag, follows, streamSlots, streamEvents, threadVotes, replyVotes, postLikes, pushDevices] = await Promise.all([
      db.from("profiles").select("*").eq("id", id).maybeSingle(),
      db.from("user_roles").select("role,created_at").eq("user_id", id),
      db.from("stream_links").select("platform,url,position,created_at").eq("profile_id", id).order("position"),
      db.from("posts").select("title,slug,excerpt,content,cover_image_url,status,published_at,created_at,updated_at").eq("author_id", id).order("created_at"),
      db.from("comments").select("post_id,content,status,created_at").eq("author_id", id).order("created_at"),
      db.from("threads").select("title,slug,body,status,created_at,updated_at").eq("author_id", id).order("created_at"),
      db.from("replies").select("thread_id,content,status,created_at").eq("author_id", id).order("created_at"),
      db.from("reports").select("target_type,target_id,reason,details,status,created_at").eq("reporter_id", id).order("created_at"),
      db.from("premium_periods").select("term_months,starts_at,ends_at,source,created_at").eq("user_id", id).order("starts_at"),
      db.rpc("my_profile_stats"),
      db.from("streamer_tags").select("name,logo_path,created_at,updated_at").eq("profile_id", id).maybeSingle(),
      db.from("tag_follows").select("notify,created_at,tag:streamer_tags(name)").eq("follower_id", id).order("created_at"),
      db.from("stream_slots").select("weekday,starts,ends,title,created_at").eq("profile_id", id).order("weekday"),
      db.from("stream_events").select("kind,starts_at,ends_at,title,created_at").eq("profile_id", id).order("starts_at"),
      db.from("thread_votes").select("value,created_at,thread:threads(title,slug)").eq("user_id", id).order("created_at"),
      db.from("reply_votes").select("value,created_at,reply_id").eq("user_id", id).order("created_at"),
      db.from("post_likes").select("created_at,post:posts(title,slug)").eq("user_id", id).order("created_at"),
      db.from("push_subscriptions").select("created_at,last_success_at").eq("user_id", id).order("created_at"),
    ]);
    for (const result of [profile, roles, streamLinks, posts, comments, threads, replies, premium, profileVisits, ownTag, follows, streamSlots, streamEvents, threadVotes, replyVotes, postLikes, pushDevices]) fail(result.error);
    return {
      profile: profile.data,
      roles: roles.data ?? [],
      streamLinks: streamLinks.data ?? [],
      blogPosts: posts.data ?? [],
      comments: comments.data ?? [],
      forumThreads: threads.data ?? [],
      forumReplies: replies.data ?? [],
      premiumPeriods: premium.data ?? [],
      // Daily totals only; visitors are anonymous.
      profileVisits: profileVisits.data ?? [],
      streamerTag: ownTag.data,
      followedTags: follows.data ?? [],
      // Weekly times are in the time zone saved on your profile.
      streamSchedule: { weekly: streamSlots.data ?? [], oneOffAndSkipped: streamEvents.data ?? [] },
      forumThreadVotes: threadVotes.data ?? [],
      forumReplyVotes: replyVotes.data ?? [],
      blogPostLikes: postLikes.data ?? [],
      // Devices with live notifications on. Their push addresses and keys are left out on purpose.
      notificationDevices: pushDevices.data ?? [],
      // Reports are visible to moderators only, so a member may not be able to read their own.
      reportsFiled: reports.error ? [] : (reports.data ?? []),
    };
  });

/** Permanently deletes the signed-in member's account. See drizzle/migrations/0003_account_deletion.sql. */
export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    // Storage files aren't removed by the database, so delete the tag logo first.
    await removeTagLogoFiles(context.supabase, context.userId);
    const { error } = await context.supabase.rpc("delete_my_account");
    fail(error);
    return { deleted: true };
  });

type AuthedClient = ReturnType<typeof client>;

async function removeTagLogoFiles(db: AuthedClient, userId: string, keep?: string) {
  const { data } = await db.storage.from(tagLogoBucket).list(userId, { limit: 100 });
  const paths = (data ?? []).map((file) => `${userId}/${file.name}`).filter((path) => path !== keep);
  if (paths.length) await db.storage.from(tagLogoBucket).remove(paths);
}

function tagError(error: { code?: string; message: string } | null) {
  if (!error) return;
  if (error.code === "42501" || error.code === "PGRST116") throw new Error("Your own tag is a Premium feature");
  if (error.code === "23505") throw new Error("Another streamer already uses this tag name");
  if (error.code === "23514") throw new Error(error.message.includes("Follow") ? "Follow this tag before showing it" : "This tag name isn't allowed");
  throw new Error(error.message);
}

type FollowRow = { tag_id: string; notify: boolean; tag: { name: string; active_logo: string | null; streamer: { username: string; display_name: string } | null } | null };

/** Tags the signed-in member follows, the one they show, and their own tag if they're a streamer. */
export const getMyTags = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyTags> => {
    const db = context.supabase;
    const [follows, profile, own, stats] = await Promise.all([
      db.from("tag_follows").select("tag_id,notify,tag:streamer_tags(name,active_logo,streamer:profiles!streamer_tags_profile_id_fkey(username,display_name))").eq("follower_id", context.userId).order("created_at"),
      db.from("profiles").select("shown_tag_id").eq("id", context.userId).single(),
      db.from("streamer_tags").select("name,logo_path,active_logo").eq("profile_id", context.userId).maybeSingle(),
      db.rpc("my_tag_stats"),
    ]);
    fail(follows.error); fail(profile.error); fail(own.error); fail(stats.error);
    const counts = stats.data?.[0];
    const ownTag = own.data as { name: string; logo_path: string | null; active_logo: string | null } | null;
    return {
      follows: ((follows.data ?? []) as unknown as FollowRow[]).flatMap((row): FollowedTag[] => row.tag ? [{ tagId: row.tag_id, name: row.tag.name, logo: row.tag.active_logo, streamer: row.tag.streamer, notify: row.notify }] : []),
      shownTagId: profile.data?.shown_tag_id ?? null,
      own: ownTag ? { name: ownTag.name, logoPath: ownTag.logo_path, activeLogo: ownTag.active_logo, followers: counts?.followers ?? 0, notifyOn: counts?.notify_on ?? 0 } : null,
    };
  });

export type TagFollower = { username: string; display_name: string; avatar_url: string | null; role: AppRole; is_live: boolean; followed_at: string; shows_tag: boolean };

/** Streamer panel: who follows your tag (public profile fields only). Empty if you have no tag. */
export const getMyTagFollowers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<TagFollower[]> => {
    const { data, error } = await context.supabase.rpc("my_tag_followers");
    fail(error);
    return (data ?? []) as TagFollower[];
  });

const tagIdInput = z.object({ tagId: z.string().uuid() });

export const followTag = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(tagIdInput)
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("tag_follows").upsert({ follower_id: context.userId, tag_id: data.tagId }, { onConflict: "follower_id,tag_id", ignoreDuplicates: true });
    tagError(error);
    return { following: true };
  });

export const unfollowTag = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(tagIdInput)
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("tag_follows").delete().eq("follower_id", context.userId).eq("tag_id", data.tagId);
    tagError(error);
    return { following: false };
  });

/** Live notifications for one streamer. Only the preference is stored until Web Push arrives (E4). */
export const setTagNotify = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(tagIdInput.extend({ notify: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase.from("tag_follows").update({ notify: data.notify }).eq("follower_id", context.userId).eq("tag_id", data.tagId).select("tag_id");
    tagError(error);
    if (!rows?.length) throw new Error("Follow this tag first");
    return { notify: data.notify };
  });

export const setShownTag = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tagId: z.string().uuid().nullable() }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("profiles").update({ shown_tag_id: data.tagId }).eq("id", context.userId);
    tagError(error);
    return { shownTagId: data.tagId };
  });

/** Creates or renames the signed-in streamer's tag (Premium: custom_tag; the database enforces it). */
export const saveMyTag = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(tagNameInput)
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const censor = await loadCensor(client());
    if (censor(data.name) !== data.name) throw new Error("This tag name isn't allowed");
    const { data: existing, error: readError } = await db.from("streamer_tags").select("profile_id").eq("profile_id", context.userId).maybeSingle();
    fail(readError);
    // An update blocked by RLS matches no row, which .single() reports as PGRST116.
    const { error } = existing
      ? await db.from("streamer_tags").update({ name: data.name, updated_at: new Date().toISOString() }).eq("profile_id", context.userId).select("profile_id").single()
      : await db.from("streamer_tags").insert({ profile_id: context.userId, name: data.name }).select("profile_id").single();
    tagError(error);
    return { name: data.name };
  });

/** Replaces the tag logo. The image's real format and size are checked here before it's stored. */
export const uploadMyTagLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ base64: z.string().max(Math.ceil((tagLogoRules.maxBytes * 4) / 3) + 8) }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    let bytes: Uint8Array;
    try { bytes = Uint8Array.from(atob(data.base64), (char) => char.charCodeAt(0)); } catch { throw new Error("The logo couldn't be read. Try another file."); }
    const problem = tagLogoProblem(bytes);
    if (problem) throw new Error(problem);
    const { format } = readImageInfo(bytes)!;
    const { data: tag, error: tagReadError } = await db.from("streamer_tags").select("logo_path").eq("profile_id", context.userId).maybeSingle();
    fail(tagReadError);
    if (!tag) throw new Error("Save a tag name first");
    const path = `${context.userId}/logo-${Date.now()}.${format === "jpeg" ? "jpg" : format}`;
    const upload = await db.storage.from(tagLogoBucket).upload(path, bytes, { contentType: imageMimeTypes[format], cacheControl: "31536000", upsert: false });
    if (upload.error) throw new Error(/row-level security|unauthori[sz]ed|403/i.test(upload.error.message) ? "Your own tag is a Premium feature" : upload.error.message);
    const { error } = await db.from("streamer_tags").update({ logo_path: path, updated_at: new Date().toISOString() }).eq("profile_id", context.userId).select("profile_id").single();
    if (error) {
      await db.storage.from(tagLogoBucket).remove([path]);
      tagError(error);
    }
    await removeTagLogoFiles(db, context.userId, path);
    return { logoPath: path };
  });

export const removeMyTagLogo = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await context.supabase.from("streamer_tags").update({ logo_path: null, updated_at: new Date().toISOString() }).eq("profile_id", context.userId);
    fail(error);
    await removeTagLogoFiles(context.supabase, context.userId);
    return { logoPath: null };
  });

export type MyPlan = {
  features: PremiumFeature[];
  /** The active premium period that ends last, if any. */
  period: { term: PremiumTerm; startsAt: string; endsAt: string; source: string } | null;
};

/** What the signed-in member may use. The database decides; see drizzle/migrations/0006_premium_entitlements.sql. */
export const getMyPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyPlan> => {
    const now = new Date().toISOString();
    const [features, periods] = await Promise.all([
      context.supabase.rpc("my_entitlements"),
      context.supabase.from("premium_periods").select("term_months,starts_at,ends_at,source").eq("user_id", context.userId).lte("starts_at", now).gt("ends_at", now).order("ends_at", { ascending: false }).limit(1),
    ]);
    fail(features.error); fail(periods.error);
    const active = periods.data?.[0];
    return {
      features: (features.data ?? []).filter(isPremiumFeature),
      period: active ? { term: active.term_months as PremiumTerm, startsAt: active.starts_at, endsAt: active.ends_at, source: active.source } : null,
    };
  });

export const getStudioData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [posts, categories] = await Promise.all([
      context.supabase.from("posts").select(postFields).eq("author_id", context.userId).order("created_at", { ascending: false }),
      context.supabase.from("categories").select("*").eq("kind", "blog").order("position"),
    ]);
    fail(posts.error); fail(categories.error);
    return { posts: (posts.data ?? []) as unknown as Post[], categories: (categories.data ?? []) as Category[] };
  });

export const getModerationData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("is_moderator", { _user_id: context.userId });
    fail(permissionError);
    if (!allowed) throw new Error("Moderator access required");
    const [reports, sanctions, profiles] = await Promise.all([
      context.supabase.from("reports").select("id,reporter_id,target_type,target_id,reason,details,status,created_at,reporter:profiles!reports_reporter_id_fkey(display_name,username,avatar_url,role,is_live)").order("created_at", { ascending: false }),
      context.supabase.from("user_sanctions").select("id,user_id,kind,reason,expires_at,created_at").order("created_at", { ascending: false }),
      context.supabase.from("profiles").select("id,username,display_name,bio,avatar_url,stream_url,is_live,created_at").order("display_name"),
    ]);
    fail(reports.error); fail(sanctions.error); fail(profiles.error);

    const reportRows = (reports.data ?? []) as unknown as Report[];
    const missingId = "00000000-0000-0000-0000-000000000000";
    const idsFor = (type: Report["target_type"]) => {
      const ids = reportRows.filter((report) => report.target_type === type).map((report) => report.target_id);
      return ids.length ? ids : [missingId];
    };
    const [postTargets, commentTargets, threadTargets, replyTargets] = await Promise.all([
      context.supabase.from("posts").select("id,title,content,slug,status").in("id", idsFor("post")),
      context.supabase.from("comments").select("id,content,status").in("id", idsFor("comment")),
      context.supabase.from("threads").select("id,title,body,slug,status").in("id", idsFor("thread")),
      context.supabase.from("replies").select("id,content,status").in("id", idsFor("reply")),
    ]);
    fail(postTargets.error); fail(commentTargets.error); fail(threadTargets.error); fail(replyTargets.error);

    const targets = new Map<string, ReportTarget>();
    for (const target of postTargets.data ?? []) targets.set(`post:${target.id}`, { title: target.title, content: target.content, slug: target.slug, status: target.status as ReportTarget["status"] });
    for (const target of commentTargets.data ?? []) targets.set(`comment:${target.id}`, { title: null, content: target.content, slug: null, status: target.status as ReportTarget["status"] });
    for (const target of threadTargets.data ?? []) targets.set(`thread:${target.id}`, { title: target.title, content: target.body, slug: target.slug, status: target.status as ReportTarget["status"] });
    for (const target of replyTargets.data ?? []) targets.set(`reply:${target.id}`, { title: null, content: target.content, slug: null, status: target.status as ReportTarget["status"] });

    return {
      reports: reportRows.map((report) => ({ ...report, target: targets.get(`${report.target_type}:${report.target_id}`) ?? null })),
      sanctions: (sanctions.data ?? []) as Sanction[],
      profiles: (profiles.data ?? []) as Profile[],
    };
  });

export const getAdminData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed, error: permissionError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    fail(permissionError);
    if (!allowed) throw new Error("Administrator access required");
    const [profiles, roles, categories] = await Promise.all([
      context.supabase.from("profiles").select("id,username,display_name,bio,avatar_url,stream_url,is_live,created_at").order("display_name"),
      context.supabase.from("user_roles").select("user_id,role"),
      context.supabase.from("categories").select("*").order("position"),
    ]);
    fail(profiles.error); fail(roles.error); fail(categories.error);
    return { profiles: (profiles.data ?? []) as Profile[], roles: roles.data ?? [], categories: (categories.data ?? []) as Category[] };
  });

export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(profileSchema)
  .handler(async ({ data, context }) => {
    const { data: profile, error } = await context.supabase.from("profiles").update({
      username: data.username,
      display_name: data.displayName,
      bio: data.bio,
      avatar_url: data.avatarUrl || null,
      updated_at: new Date().toISOString(),
    }).eq("id", context.userId).select(profileFields).single();
    fail(error);
    return required(profile) as Profile;
  });

export const saveMyStreamLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(streamLinksInput)
  .handler(async ({ data, context }) => {
    const removed = await context.supabase.from("stream_links").delete().eq("profile_id", context.userId);
    fail(removed.error);
    if (data.urls.length) {
      const { error } = await context.supabase.from("stream_links").insert(data.urls.map((url, position) => ({ profile_id: context.userId, platform: detectPlatform(url), url, position })));
      fail(error);
    }
    const { data: profile, error: profileError } = await context.supabase.from("profiles").select("stream_url").eq("id", context.userId).single();
    fail(profileError);
    if (profile?.stream_url && !data.urls.includes(profile.stream_url)) {
      const { error } = await context.supabase.from("profiles").update({ is_live: false, stream_url: null, updated_at: new Date().toISOString() }).eq("id", context.userId);
      fail(error);
    }
    return { success: true };
  });

export const setMyLiveStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(liveStatusInput)
  .handler(async ({ data, context }) => {
    if (!data.linkId) {
      const { error } = await context.supabase.from("profiles").update({ is_live: false, updated_at: new Date().toISOString() }).eq("id", context.userId);
      fail(error);
      return { live: false, url: null };
    }
    const [{ data: streamer }, { data: admin }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "streamer" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
    ]);
    if (!streamer && !admin) throw new Error("Ask an administrator for the streamer role to go live");
    const { data: link, error: linkError } = await context.supabase.from("stream_links").select("url").eq("id", data.linkId).eq("profile_id", context.userId).single();
    fail(linkError);
    const url = required(link, "Choose one of your own channels").url;
    const { data: before, error: beforeError } = await context.supabase.from("profiles").select("is_live").eq("id", context.userId).single();
    fail(beforeError);
    const { error } = await context.supabase.from("profiles").update({ is_live: true, stream_url: url, updated_at: new Date().toISOString() }).eq("id", context.userId);
    fail(error);
    // Only going live (not switching channel while live) notifies followers.
    if (!before?.is_live) {
      const request = getRequest() as NitroRequest;
      const work = notifyLiveFollowers(context.supabase, context.userId, url, request);
      // Let the Worker finish sending after the response, so Go live stays instant.
      if (request.waitUntil) request.waitUntil(work); else await work;
    }
    return { live: true, url };
  });

function vapidKeys(request: NitroRequest): VapidKeys | null {
  const bindings = (request.runtime?.cloudflare?.env ?? {}) as Record<string, string | undefined>;
  const privateKey = bindings["VAPID_PRIVATE_KEY"] ?? process.env["VAPID_PRIVATE_KEY"];
  const publicKey = import.meta.env["VITE_VAPID_PUBLIC_KEY"] as string | undefined;
  return privateKey && publicKey ? { privateKey, publicKey, subject: `mailto:${privacyEmail}` } : null;
}

/** Sends "<name> is streaming" to followers who asked for it. Never throws: going live must not fail because of it. */
async function notifyLiveFollowers(db: AuthedClient, userId: string, url: string, request: NitroRequest) {
  try {
    const vapid = vapidKeys(request);
    if (!vapid) { console.warn("[push] VAPID_PRIVATE_KEY is not set; live notifications are off"); return; }
    const { data: devices, error } = await db.rpc("claim_live_push");
    if (error) { if (error.code !== "42501") console.warn(`[push] ${error.message}`); return; }
    if (!devices?.length) return;
    const { data: me } = await db.from("profiles").select("display_name,username").eq("id", userId).single();
    const name = me?.display_name ?? "A streamer";
    const message = { title: `${name} is streaming`, body: `Live now on ${platformLabels[detectPlatform(url)]}. Tap to watch.`, url, tag: `live-${me?.username ?? userId}` };
    const topic = `live${userId.replace(/-/g, "").slice(0, 28)}`;
    const results: PushResult[] = [];
    for (let index = 0; index < devices.length; index += 25) {
      results.push(...await Promise.all(devices.slice(index, index + 25).map((device) => sendPush(device, message, vapid, { topic }))));
    }
    const { error: finishError } = await db.rpc("finish_live_push", {
      p_send_id: devices[0]!.send_id,
      p_delivered: results.filter((result) => result.ok).length,
      p_delivered_endpoints: results.filter((result) => result.ok).map((result) => result.endpoint),
      p_gone_endpoints: results.filter((result) => result.gone).map((result) => result.endpoint),
    });
    if (finishError) console.warn(`[push] ${finishError.message}`);
  } catch (error) {
    console.error("[push] live notification failed", error);
  }
}

const pushSubscriptionInput = z.object({
  endpoint: z.string().url().max(1000).startsWith("https://"),
  p256dh: z.string().regex(/^[A-Za-z0-9_-]{80,100}$/),
  auth: z.string().regex(/^[A-Za-z0-9_-]{16,32}$/),
});

/** Saves this device for live notifications, after the member allowed them in their browser. */
export const savePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(pushSubscriptionInput)
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("save_push_subscription", { p_endpoint: data.endpoint, p_p256dh: data.p256dh, p_auth: data.auth });
    fail(error);
    return { saved: true };
  });

export const removePushSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ endpoint: z.string().max(1000).nullable() }))
  .handler(async ({ context, data }) => {
    let query = context.supabase.from("push_subscriptions").delete().eq("user_id", context.userId);
    if (data.endpoint) query = query.eq("endpoint", data.endpoint);
    const { error } = await query;
    fail(error);
    return { removed: true };
  });

/** Devices the signed-in member gets notifications on, and (for streamers) their sending allowance. */
export const getMyPushStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [devices, status] = await Promise.all([
      context.supabase.from("push_subscriptions").select("endpoint,created_at").eq("user_id", context.userId),
      context.supabase.rpc("my_live_push_status"),
    ]);
    fail(devices.error); fail(status.error);
    const row = status.data?.[0];
    return {
      endpoints: (devices.data ?? []).map((device) => device.endpoint),
      maySend: row?.may_send ?? false,
      sentLast24h: row?.sent_last_24h ?? 0,
      dailyLimit: row?.daily_limit ?? 3,
      reachableDevices: row?.reachable_devices ?? 0,
    };
  });

export const createBlogPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(postInput)
  .handler(async ({ data, context }) => {
    const { data: allowed, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "streamer" });
    fail(roleError);
    const { data: admin, error: adminError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    fail(adminError);
    if (!allowed && !admin) throw new Error("Streamer access required");
    return insertWithSlug(data.title, (slug) => context.supabase.from("posts").insert({
      author_id: context.userId,
      category_id: data.categoryId,
      title: data.title,
      slug,
      excerpt: data.excerpt,
      content: data.content,
      cover_image_url: data.coverImageUrl || null,
      status: data.status,
      published_at: data.publishAt ?? null,
    }).select("id,slug,status,published_at").single());
  });

export const updateBlogPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(postInput.extend({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: allowed, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "streamer" });
    fail(roleError);
    const { data: admin, error: adminError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    fail(adminError);
    if (!allowed && !admin) throw new Error("Streamer access required");
    const { data: post, error } = await context.supabase.from("posts").update({
      category_id: data.categoryId,
      title: data.title,
      excerpt: data.excerpt,
      content: data.content,
      cover_image_url: data.coverImageUrl || null,
      status: data.status,
      published_at: data.publishAt ?? null,
      updated_at: new Date().toISOString(),
    }).eq("id", data.id).eq("author_id", context.userId).select("id,slug,status,published_at").single();
    fail(error);
    return required(post);
  });

export const createForumThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(threadInput)
  .handler(async ({ data, context }) => {
    return insertWithSlug<{ id: string; slug: string }>(data.title, (slug) => context.supabase.from("threads").insert({ title: data.title, body: data.body, category_id: data.categoryId, author_id: context.userId, slug }).select("id,slug").single());
  });

export const createPostComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ postId: z.string().uuid(), content: messageInput.shape.content.max(3000) }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("comments").insert({ post_id: data.postId, author_id: context.userId, content: data.content });
    fail(error);
    return { success: true };
  });

export const createThreadReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ threadId: z.string().uuid(), content: messageInput.shape.content }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("replies").insert({ thread_id: data.threadId, author_id: context.userId, content: data.content });
    fail(error);
    return { success: true };
  });

export const reportContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    targetType: z.enum(["post", "comment", "thread", "reply"]),
    targetId: z.string().uuid(),
    reason: z.string().trim().min(3).max(100),
    details: z.string().trim().max(1000),
  }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("reports").insert({
      reporter_id: context.userId,
      target_type: data.targetType,
      target_id: data.targetId,
      reason: data.reason,
      details: data.details,
    });
    fail(error);
    return { success: true };
  });

export const resolveContentReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), status: z.enum(["resolved", "dismissed"]) }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("is_moderator", { _user_id: context.userId });
    if (!allowed) throw new Error("Moderator access required");
    const { error } = await context.supabase.from("reports").update({ status: data.status, resolved_by: context.userId, resolved_at: new Date().toISOString() }).eq("id", data.id);
    fail(error);
    return { success: true };
  });

export const moderateContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    targetType: z.enum(["post", "comment", "thread", "reply"]),
    targetId: z.string().uuid(),
    action: z.enum(["hide", "restore", "delete"]),
  }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("is_moderator", { _user_id: context.userId });
    if (!allowed) throw new Error("Moderator access required");
    let error: { message: string } | null = null;
    if (data.action === "delete") {
      if (data.targetType === "post") error = (await context.supabase.from("posts").delete().eq("id", data.targetId)).error;
      if (data.targetType === "comment") error = (await context.supabase.from("comments").delete().eq("id", data.targetId)).error;
      if (data.targetType === "thread") error = (await context.supabase.from("threads").delete().eq("id", data.targetId)).error;
      if (data.targetType === "reply") error = (await context.supabase.from("replies").delete().eq("id", data.targetId)).error;
    } else {
      const status = data.action === "hide" ? "hidden" : data.targetType === "post" ? "published" : "visible";
      if (data.targetType === "post") error = (await context.supabase.from("posts").update({ status }).eq("id", data.targetId)).error;
      if (data.targetType === "comment") error = (await context.supabase.from("comments").update({ status }).eq("id", data.targetId)).error;
      if (data.targetType === "thread") error = (await context.supabase.from("threads").update({ status }).eq("id", data.targetId)).error;
      if (data.targetType === "reply") error = (await context.supabase.from("replies").update({ status }).eq("id", data.targetId)).error;
    }
    fail(error);
    return { success: true };
  });

export const moderateThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), isPinned: z.boolean(), isLocked: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("is_moderator", { _user_id: context.userId });
    if (!allowed) throw new Error("Moderator access required");
    const { error } = await context.supabase.from("threads").update({ is_pinned: data.isPinned, is_locked: data.isLocked }).eq("id", data.id);
    fail(error);
    return { success: true };
  });

export const editModeratedContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    targetType: z.enum(["post", "comment", "thread", "reply"]),
    targetId: z.string().uuid(),
    content: z.string().trim().min(1).max(30000),
  }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("is_moderator", { _user_id: context.userId });
    if (!allowed) throw new Error("Moderator access required");
    let error: { message: string } | null = null;
    if (data.targetType === "post") error = (await context.supabase.from("posts").update({ content: data.content, updated_at: new Date().toISOString() }).eq("id", data.targetId)).error;
    if (data.targetType === "thread") error = (await context.supabase.from("threads").update({ body: data.content }).eq("id", data.targetId)).error;
    if (data.targetType === "comment") error = (await context.supabase.from("comments").update({ content: data.content, updated_at: new Date().toISOString() }).eq("id", data.targetId)).error;
    if (data.targetType === "reply") error = (await context.supabase.from("replies").update({ content: data.content, updated_at: new Date().toISOString() }).eq("id", data.targetId)).error;
    fail(error);
    return { success: true };
  });

export const issueUserSanction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    userId: z.string().uuid(),
    kind: z.enum(["warning", "temporary_ban"]),
    reason: z.string().trim().min(3).max(500),
    days: z.number().int().min(1).max(30).optional(),
  }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("is_moderator", { _user_id: context.userId });
    if (!allowed) throw new Error("Moderator access required");
    if (data.userId === context.userId) throw new Error("You cannot sanction your own account");
    const { data: targetAdmin } = await context.supabase.rpc("has_role", { _user_id: data.userId, _role: "admin" });
    const { data: targetModerator } = await context.supabase.rpc("has_role", { _user_id: data.userId, _role: "moderator" });
    const { data: admin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if ((targetAdmin || targetModerator) && !admin) throw new Error("Only an administrator can sanction staff");
    const expiresAt = data.kind === "temporary_ban" ? new Date(Date.now() + (data.days ?? 1) * 86400000).toISOString() : null;
    const { error } = await context.supabase.from("user_sanctions").insert({ user_id: data.userId, moderator_id: context.userId, kind: data.kind, reason: data.reason, expires_at: expiresAt });
    fail(error);
    return { success: true };
  });

export const assignUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ userId: z.string().uuid(), role: z.enum(["user", "streamer", "moderator", "admin"]) }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!allowed) throw new Error("Administrator access required");
    if (data.userId === context.userId && data.role !== "admin") throw new Error("Keep your own administrator role while managing users");
    const removed = await context.supabase.from("user_roles").delete().eq("user_id", data.userId);
    fail(removed.error);
    const { error } = await context.supabase.from("user_roles").insert({ user_id: data.userId, role: data.role as AppRole });
    fail(error);
    return { success: true };
  });

export const saveCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(60),
    description: z.string().trim().max(240),
    kind: z.enum(["blog", "forum"]),
    position: z.number().int().min(0).max(999),
  }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!allowed) throw new Error("Administrator access required");
    const values = { name: data.name, description: data.description, kind: data.kind, position: data.position, slug: slugify(data.name) };
    const result = data.id
      ? await context.supabase.from("categories").update(values).eq("id", data.id)
      : await context.supabase.from("categories").insert(values);
    fail(result.error);
    return { success: true };
  });

export const removeCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (!allowed) throw new Error("Administrator access required");
    const { error } = await context.supabase.from("categories").delete().eq("id", data.id);
    fail(error);
    return { success: true };
  });

export const getBannedWords = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed } = await context.supabase.rpc("is_moderator", { _user_id: context.userId });
    if (!allowed) throw new Error("Moderator access required");
    const { data, error } = await context.supabase.from("banned_words").select("id,word").order("word");
    fail(error);
    return data ?? [];
  });

export const addBannedWord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(bannedWordInput)
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("is_moderator", { _user_id: context.userId });
    if (!allowed) throw new Error("Moderator access required");
    const { error } = await context.supabase.from("banned_words").insert({ word: data.word, created_by: context.userId });
    if (error?.code === "23505") throw new Error(`"${data.word}" is already on the list`);
    fail(error);
    censorCache = null;
    return { success: true };
  });

export const removeBannedWord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("is_moderator", { _user_id: context.userId });
    if (!allowed) throw new Error("Moderator access required");
    const { error } = await context.supabase.from("banned_words").delete().eq("id", data.id);
    fail(error);
    censorCache = null;
    return { success: true };
  });

export const gameHubQuery = (slug: string) => queryOptions({ queryKey: ["game-hub", slug], queryFn: () => getGameHub({ data: { slug } }) });
/** Admin-only visit statistics: one row per day (Polish time), oldest first, plus crawler totals. */
/** Counts a view of a streamer's profile. Called by the profile page; never fails the page. */
export const recordProfileView = createServerFn({ method: "POST" })
  .inputValidator(z.object({ username: z.string().regex(/^[a-zA-Z0-9_]{3,30}$/) }))
  .handler(async ({ data }) => {
    // Local development shares the production database; keep test traffic out of the statistics.
    if (import.meta.env.DEV) return { counted: false };
    const request = getRequest();
    return { counted: await recordProfileVisit(request, data.username, statsEnv(request)) };
  });

/** Daily profile visits: the owner's own (Premium), or any profile for administrators. */
export const getProfileStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ days: z.number().int().min(1).max(366), profileId: z.string().uuid().optional() }))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase.rpc("get_profile_stats", { p_profile_id: data.profileId ?? context.userId, p_days: data.days });
    fail(error);
    return { days: (rows ?? []).map((row) => ({ day: row.day, visits: row.views, unique: row.unique_visitors })) };
  });

/** Administrators: streamer profiles ranked by visits. */
export const getProfileStatsRanking = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ days: z.number().int().min(1).max(366) }))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase.rpc("get_profile_stats_ranking", { p_days: data.days });
    fail(error);
    return (rows ?? []).map((row) => ({ profileId: row.profile_id, username: row.username, displayName: row.display_name, visits: Number(row.views), unique: Number(row.unique_visitors) }));
  });

export const getSiteStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ days: z.number().int().min(1).max(366) }))
  .handler(async ({ context, data }) => {
    const [days, bots] = await Promise.all([
      context.supabase.rpc("get_site_stats", { p_days: data.days }),
      context.supabase.rpc("get_site_bot_stats", { p_days: data.days }),
    ]);
    fail(days.error); fail(bots.error);
    return {
      days: (days.data ?? []).map((row) => ({ day: row.day, visits: row.page_views, unique: row.unique_visitors, bots: row.bot_views })),
      bots: (bots.data ?? []).map((row) => ({ bot: row.bot, views: Number(row.views) })),
    };
  });

// Forum votes and blog hearts -----------------------------------------------
// One per member and item, never on your own content (0012_votes_likes.sql).
// Totals are public; members only read their own votes.
export type MyThreadVotes = { thread: -1 | 0 | 1; replies: Record<string, -1 | 1> };

export const getMyThreadVotes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ threadId: z.string().uuid() }))
  .handler(async ({ context, data }): Promise<MyThreadVotes> => {
    const db = context.supabase;
    const [thread, replies] = await Promise.all([
      db.from("thread_votes").select("value").eq("thread_id", data.threadId).eq("user_id", context.userId).maybeSingle(),
      db.from("reply_votes").select("reply_id,value,reply:replies!inner(thread_id)").eq("user_id", context.userId).eq("reply.thread_id", data.threadId),
    ]);
    fail(thread.error); fail(replies.error);
    return {
      thread: (thread.data?.value ?? 0) as -1 | 0 | 1,
      replies: Object.fromEntries((replies.data ?? []).map((row) => [row.reply_id, row.value as -1 | 1])),
    };
  });

export const getMyPostLike = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ postId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { data: row, error } = await context.supabase.from("post_likes").select("post_id").eq("post_id", data.postId).eq("user_id", context.userId).maybeSingle();
    fail(error);
    return { liked: Boolean(row) };
  });

const voteValue = z.union([z.literal(-1), z.literal(0), z.literal(1)]);

export const voteOnThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ threadId: z.string().uuid(), value: voteValue }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const { error } = data.value === 0
      ? await db.from("thread_votes").delete().eq("thread_id", data.threadId).eq("user_id", context.userId)
      : await db.from("thread_votes").upsert({ thread_id: data.threadId, user_id: context.userId, value: data.value }, { onConflict: "thread_id,user_id" });
    fail(error);
    const { data: row, error: scoreError } = await db.from("threads").select("score:thread_score").eq("id", data.threadId).single();
    fail(scoreError);
    return { value: data.value, score: (row as unknown as { score: number }).score };
  });

export const voteOnReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ replyId: z.string().uuid(), value: voteValue }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const { error } = data.value === 0
      ? await db.from("reply_votes").delete().eq("reply_id", data.replyId).eq("user_id", context.userId)
      : await db.from("reply_votes").upsert({ reply_id: data.replyId, user_id: context.userId, value: data.value }, { onConflict: "reply_id,user_id" });
    fail(error);
    const { data: row, error: scoreError } = await db.from("replies").select("score:reply_score").eq("id", data.replyId).single();
    fail(scoreError);
    return { value: data.value, score: (row as unknown as { score: number }).score };
  });

export const setPostLike = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ postId: z.string().uuid(), liked: z.boolean() }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const { error } = data.liked
      ? await db.from("post_likes").upsert({ post_id: data.postId, user_id: context.userId }, { onConflict: "post_id,user_id", ignoreDuplicates: true })
      : await db.from("post_likes").delete().eq("post_id", data.postId).eq("user_id", context.userId);
    fail(error);
    const { data: row, error: countError } = await db.from("posts").select("likes:like_count").eq("id", data.postId).single();
    fail(countError);
    return { liked: data.liked, likes: (row as unknown as { likes: number }).likes };
  });

// Stream calendar ------------------------------------------------------------
// Weekly plan in the streamer's time zone, plus one-off streams and skipped
// dates. Public to read; RLS and triggers in 0011_stream_schedule.sql decide
// who may write and enforce the limits.
const slotFields = "id,weekday,starts,ends,title";
const eventFields = "id,kind,slot_id,starts_at,ends_at,title";
type ScheduleStreamer = { id: string; username: string; display_name: string; avatar_url: string | null; role: AppRole; is_live: boolean; timezone: string | null };
export type UpcomingStreamer = { streamer: ScheduleStreamer; schedule: StreamSchedule };

const cleanSchedule = (censor: Censor) => (timezone: string | null, slots: StreamSlot[], events: StreamEvent[]): StreamSchedule => ({
  timezone,
  slots: slots
    .map((slot) => ({ id: slot.id, weekday: slot.weekday, starts: slot.starts.slice(0, 5), ends: slot.ends.slice(0, 5), title: censor(slot.title) }))
    .sort((a, b) => a.weekday - b.weekday || a.starts.localeCompare(b.starts)),
  events: events.map((event) => ({ id: event.id, kind: event.kind, slot_id: event.slot_id, starts_at: event.starts_at, ends_at: event.ends_at, title: censor(event.title) })),
});

async function loadSchedule(db: ReturnType<typeof client>, profileId: string, timezone: string | null, censor: Censor): Promise<StreamSchedule> {
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const [slots, events] = await Promise.all([
    db.from("stream_slots").select(slotFields).eq("profile_id", profileId),
    db.from("stream_events").select(eventFields).eq("profile_id", profileId).gt("ends_at", since).order("starts_at").limit(200),
  ]);
  fail(slots.error); fail(events.error);
  return cleanSchedule(censor)(timezone, (slots.data ?? []) as StreamSlot[], (events.data ?? []) as StreamEvent[]);
}

export const getStreamSchedule = createServerFn({ method: "GET" })
  .inputValidator(z.object({ profileId: z.string().uuid() }))
  .handler(async ({ data }) => {
    const db = client();
    const [{ data: profile, error }, censor] = await Promise.all([db.from("profiles").select("timezone").eq("id", data.profileId).maybeSingle(), loadCensor(db)]);
    fail(error);
    return loadSchedule(db, data.profileId, profile?.timezone ?? null, censor);
  });

/** Everyone's calendar for the coming week, for "Upcoming streams" on /live. */
export const getUpcomingStreams = createServerFn({ method: "GET" }).handler(async (): Promise<UpcomingStreamer[]> => {
  const db = client();
  const since = new Date(Date.now() - 86_400_000).toISOString();
  const until = new Date(Date.now() + 8 * 86_400_000).toISOString();
  const [slots, events, censor] = await Promise.all([
    db.from("stream_slots").select(`${slotFields},profile_id`).limit(2000),
    db.from("stream_events").select(`${eventFields},profile_id`).gt("ends_at", since).lt("starts_at", until).order("starts_at").limit(2000),
    loadCensor(db),
  ]);
  fail(slots.error); fail(events.error);
  const slotRows = (slots.data ?? []) as (StreamSlot & { profile_id: string })[];
  const eventRows = (events.data ?? []) as (StreamEvent & { profile_id: string })[];
  const ids = [...new Set([...slotRows, ...eventRows].map((row) => row.profile_id))];
  if (!ids.length) return [];
  const { data: profiles, error } = await db.from("profiles").select("id,username,display_name,avatar_url,role,is_live,timezone").in("id", ids).in("role", ["streamer", "admin"]);
  fail(error);
  const clean = cleanSchedule(censor);
  return ((profiles ?? []) as ScheduleStreamer[]).filter((profile) => profile.timezone).map((profile) => ({
    streamer: { ...profile, display_name: censor(profile.display_name) },
    schedule: clean(profile.timezone, slotRows.filter((row) => row.profile_id === profile.id), eventRows.filter((row) => row.profile_id === profile.id)),
  }));
});

const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use a time like 18:00");
const scheduleTitle = z.string().trim().max(60, "Keep the title under 60 characters").default("");
const instant = z.string().datetime({ offset: true });

export const saveMyTimezone = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ timezone: z.string().min(1).max(64).refine(isTimeZone, "Unknown time zone") }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("profiles").update({ timezone: data.timezone }).eq("id", context.userId);
    fail(error);
    return { timezone: data.timezone };
  });

export const saveMyWeeklyPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({
    slots: z.array(z.object({ id: z.string().uuid().optional(), weekday: z.number().int().min(1).max(7), starts: timeOfDay, ends: timeOfDay, title: scheduleTitle }))
      .max(21, "A weekly plan can have at most 21 time slots")
      .refine((slots) => slots.every((slot) => slot.starts !== slot.ends), "A stream can't start and end at the same time"),
  }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const { data: existing, error } = await db.from("stream_slots").select("id").eq("profile_id", context.userId);
    fail(error);
    const known = new Set((existing ?? []).map((row) => row.id));
    const kept = data.slots.filter((slot) => slot.id && known.has(slot.id));
    const removed = [...known].filter((id) => !kept.some((slot) => slot.id === id));
    if (removed.length) fail((await db.from("stream_slots").delete().eq("profile_id", context.userId).in("id", removed)).error);
    for (const slot of kept) fail((await db.from("stream_slots").update({ weekday: slot.weekday, starts: slot.starts, ends: slot.ends, title: slot.title }).eq("id", slot.id!).eq("profile_id", context.userId)).error);
    const added = data.slots.filter((slot) => !slot.id || !known.has(slot.id));
    if (added.length) fail((await db.from("stream_slots").insert(added.map((slot) => ({ profile_id: context.userId, weekday: slot.weekday, starts: slot.starts, ends: slot.ends, title: slot.title })))).error);
    return { saved: data.slots.length };
  });

export const addMyStream = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ startsAt: instant, endsAt: instant, title: scheduleTitle }).refine((value) => Date.parse(value.endsAt) > Date.parse(value.startsAt), "The stream must end after it starts"))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("stream_events").insert({ profile_id: context.userId, kind: "extra", starts_at: data.startsAt, ends_at: data.endsAt, title: data.title });
    fail(error);
    return { added: true };
  });

export const skipMyStreamSlot = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ slotId: z.string().uuid(), startsAt: instant, endsAt: instant }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("stream_events").insert({ profile_id: context.userId, kind: "skipped", slot_id: data.slotId, starts_at: data.startsAt, ends_at: data.endsAt });
    if (error?.code === "23505") return { skipped: true };
    fail(error);
    return { skipped: true };
  });

export const deleteMyStreamEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.from("stream_events").delete().eq("id", data.id).eq("profile_id", context.userId);
    fail(error);
    return { deleted: true };
  });

export const liveQuery = () => queryOptions({ queryKey: ["live"], queryFn: () => getLiveStreams() });
export const upcomingStreamsQuery = () => queryOptions({ queryKey: ["upcoming-streams"], queryFn: () => getUpcomingStreams() });
export const streamScheduleQuery = (profileId: string) => queryOptions({ queryKey: ["stream-schedule", profileId], queryFn: () => getStreamSchedule({ data: { profileId } }) });
export const bannedWordsQuery = () => queryOptions({ queryKey: ["banned-words"], queryFn: () => getBannedWords() });
export const homeQuery = () => queryOptions({ queryKey: ["community-home"], queryFn: () => getCommunityHome() });
export const blogQuery = () => queryOptions({ queryKey: ["blog"], queryFn: () => getBlogPosts() });
export const postQuery = (slug: string) => queryOptions({ queryKey: ["post", slug], queryFn: () => getPost({ data: { slug } }) });
export const forumQuery = () => queryOptions({ queryKey: ["forum"], queryFn: () => getForum() });
export const threadQuery = (slug: string) => queryOptions({ queryKey: ["thread", slug], queryFn: () => getThread({ data: { slug } }) });
export const profileQuery = (username: string) => queryOptions({ queryKey: ["public-profile", username], queryFn: () => getPublicProfile({ data: { username } }) });
export const myPushStatusQuery = () => queryOptions({ queryKey: ["my-push"], queryFn: () => getMyPushStatus() });
export const myTagsQuery = () => queryOptions({ queryKey: ["my-tags"], queryFn: () => getMyTags() });
export const myThreadVotesQuery = (threadId: string) => queryOptions({ queryKey: ["my-votes", threadId], queryFn: () => getMyThreadVotes({ data: { threadId } }) });
export const myPostLikeQuery = (postId: string) => queryOptions({ queryKey: ["my-like", postId], queryFn: () => getMyPostLike({ data: { postId } }) });
export const myTagFollowersQuery = () => queryOptions({ queryKey: ["my-tags", "followers"], queryFn: () => getMyTagFollowers() });
export const myPlanQuery =() => queryOptions({ queryKey: ["my-plan"], queryFn: () => getMyPlan() });
export const studioQuery = () => queryOptions({ queryKey: ["studio"], queryFn: () => getStudioData() });
export const moderationQuery = () => queryOptions({ queryKey: ["moderation"], queryFn: () => getModerationData() });
export const adminQuery = () => queryOptions({ queryKey: ["admin"], queryFn: () => getAdminData() });
export const profileStatsQuery = (days: number, profileId?: string) => queryOptions({ queryKey: ["profile-stats", profileId ?? "me", days], queryFn: () => getProfileStats({ data: { days, profileId } }), refetchInterval: 60_000 });
export const profileStatsRankingQuery = (days: number) => queryOptions({ queryKey: ["profile-stats-ranking", days], queryFn: () => getProfileStatsRanking({ data: { days } }) });
export const siteStatsQuery = (days: number) => queryOptions({ queryKey: ["site-stats", days], queryFn: () => getSiteStats({ data: { days } }), refetchInterval: 30_000 });
