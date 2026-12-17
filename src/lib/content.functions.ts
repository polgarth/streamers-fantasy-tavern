import { createServerFn } from "@tanstack/react-start";
import { notFound } from "@tanstack/react-router";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { messageInput, postInput, threadInput } from "@/lib/validation";
import { findGameHub } from "@/lib/games";
import type { Category, Comment, Post, Profile, Reply, Thread } from "@/lib/community-types";
import {
  cleanMessage,
  cleanPost,
  cleanProfile,
  cleanThread,
  client,
  fail,
  insertWithSlug,
  loadCensor,
  messageFields,
  postDetailFields,
  postFields,
  profileFields,
  profileWithLinksFields,
  requireStreamer,
  required,
  sortLinks,
  streamStatusFields,
  threadFields,
} from "@/lib/community-db";
import { scheduleTwitchRefresh } from "@/lib/twitch-sync";
import { featuredFirst, featuredOrder } from "@/lib/featured";
import { loadSchedule } from "@/lib/schedule.functions";
import { loadTagCounts } from "@/lib/search-tags.functions";

export const getCommunityHome = createServerFn({ method: "GET" }).handler(async () => {
  scheduleTwitchRefresh();
  const db = client();
  const now = new Date().toISOString();
  const [posts, threads, categories, live, featured, censor] = await Promise.all([
    db
      .from("posts")
      .select(postFields)
      .eq("status", "published")
      .lte("published_at", now)
      .order("published_at", { ascending: false })
      .limit(3),
    db
      .from("threads")
      .select(threadFields)
      .eq("status", "visible")
      .order("is_pinned", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(4),
    db.from("categories").select("*").order("position"),
    db
      .from("profiles")
      .select(`${profileFields},featured,${streamStatusFields}`)
      .eq("is_live", true)
      .limit(24),
    db.from("profiles").select(`${profileFields},featured`).eq("featured", true).limit(60),
    loadCensor(db),
  ]);
  fail(posts.error);
  fail(threads.error);
  fail(categories.error);
  fail(live.error);
  fail(featured.error);
  const tags = await loadTagCounts(db, censor);
  return {
    tags: tags.slice(0, 8),
    posts: ((posts.data ?? []) as unknown as Post[]).map(cleanPost(censor)),
    threads: ((threads.data ?? []) as unknown as Thread[]).map(cleanThread(censor)),
    categories: (categories.data ?? []) as Category[],
    live: featuredFirst((live.data ?? []) as unknown as Profile[])
      .slice(0, 4)
      .map(cleanProfile(censor)),
    featured: featuredOrder((featured.data ?? []) as unknown as Profile[])
      .slice(0, 8)
      .map(cleanProfile(censor)),
  };
});

export const getLiveStreams = createServerFn({ method: "GET" }).handler(async () => {
  scheduleTwitchRefresh();
  const db = client();
  const [{ data, error }, censor] = await Promise.all([
    db
      .from("profiles")
      .select(`${profileWithLinksFields},featured,${streamStatusFields}`)
      .eq("is_live", true)
      .order("updated_at", { ascending: false }),
    loadCensor(db),
  ]);
  fail(error);
  return {
    live: featuredFirst((data ?? []) as unknown as Profile[])
      .map(sortLinks)
      .map(cleanProfile(censor)),
  };
});

/** Everyone who streams in the Tavern: streamers, plus administrators who added a channel. Live first, then by name. */
export const getStreamers = createServerFn({ method: "GET" }).handler(async () => {
  scheduleTwitchRefresh();
  const db = client();
  const [{ data, error }, censor] = await Promise.all([
    db
      .from("profiles")
      .select(
        `${profileWithLinksFields},tag:streamer_tags!streamer_tags_profile_id_fkey(profile_id,name,active_logo)`,
      )
      .in("role", ["streamer", "creator", "admin"])
      .limit(500),
    loadCensor(db),
  ]);
  fail(error);
  const streamers = ((data ?? []) as unknown as Profile[])
    .filter(
      (profile) =>
        profile.role === "streamer" ||
        profile.role === "creator" ||
        (profile.stream_links?.length ?? 0) > 0,
    )
    .sort(
      (a, b) =>
        Number(b.is_live) - Number(a.is_live) ||
        a.display_name.localeCompare(b.display_name, "en", { sensitivity: "base" }),
    );
  return { streamers: streamers.map(sortLinks).map(cleanProfile(censor)) };
});

export const getBlogPosts = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const [{ data, error }, categories, censor] = await Promise.all([
    db
      .from("posts")
      .select(postFields)
      .eq("status", "published")
      .lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false }),
    db.from("categories").select("*").eq("kind", "blog").order("position"),
    loadCensor(db),
  ]);
  fail(error);
  fail(categories.error);
  return {
    posts: ((data ?? []) as unknown as Post[]).map(cleanPost(censor)),
    categories: (categories.data ?? []) as Category[],
  };
});

export const getPost = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(100) }))
  .handler(async ({ data: input }) => {
    const db = client();
    const now = new Date().toISOString();
    const [{ data, error }, censor] = await Promise.all([
      db
        .from("posts")
        .select(postDetailFields)
        .eq("slug", input.slug)
        .eq("status", "published")
        .lte("published_at", now)
        .maybeSingle(),
      loadCensor(db),
    ]);
    fail(error);
    if (!data) throw notFound();
    const post = data;
    const related = await db
      .from("posts")
      .select(postFields)
      .eq("status", "published")
      .lte("published_at", now)
      .neq("id", post.id)
      .eq("category_id", post.category_id ?? "00000000-0000-0000-0000-000000000000")
      .order("published_at", { ascending: false })
      .limit(3);
    fail(related.error);
    const comments = await db
      .from("comments")
      .select(`post_id,${messageFields}`)
      .eq("post_id", post.id)
      .eq("status", "visible")
      .order("created_at");
    fail(comments.error);
    const detail = post as unknown as Post;
    if (detail.author?.stream_links)
      detail.author.stream_links.sort((a, b) => a.position - b.position);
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
    const { data: category, error: categoryError } = await db
      .from("categories")
      .select("*")
      .eq("kind", "blog")
      .eq("slug", hub.slug)
      .maybeSingle();
    fail(categoryError);
    const keywordFilter = hub.keywords
      .map((word) => `title.ilike.%${word.replace(/[%,()]/g, "")}%`)
      .join(",");
    const [posts, threads, live, censor] = await Promise.all([
      category
        ? db
            .from("posts")
            .select(postFields)
            .eq("status", "published")
            .lte("published_at", now)
            .eq("category_id", category.id)
            .order("published_at", { ascending: false })
            .limit(12)
        : Promise.resolve({ data: [], error: null }),
      db
        .from("threads")
        .select(threadFields)
        .eq("status", "visible")
        .or(keywordFilter)
        .order("updated_at", { ascending: false })
        .limit(6),
      db
        .from("profiles")
        .select(`${profileFields},featured,${streamStatusFields}`)
        .eq("is_live", true)
        .limit(24),
      loadCensor(db),
    ]);
    fail(posts.error);
    fail(threads.error);
    fail(live.error);
    return {
      posts: ((posts.data ?? []) as unknown as Post[]).map(cleanPost(censor)),
      threads: ((threads.data ?? []) as unknown as Thread[]).map(cleanThread(censor)),
      live: featuredFirst((live.data ?? []) as unknown as Profile[])
        .slice(0, 4)
        .map(cleanProfile(censor)),
    };
  });

export const getSitemapData = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const [posts, threads, streamers] = await Promise.all([
    db
      .from("posts")
      .select("slug,published_at,updated_at,author:profiles(username)")
      .eq("status", "published")
      .lte("published_at", new Date().toISOString())
      .order("published_at", { ascending: false })
      .limit(5000),
    db
      .from("threads")
      .select("slug,updated_at")
      .eq("status", "visible")
      .order("updated_at", { ascending: false })
      .limit(5000),
    db.from("profiles").select("username,updated_at,stream_links!inner(id)").limit(5000),
  ]);
  fail(posts.error);
  fail(threads.error);
  fail(streamers.error);
  const postRows = (posts.data ?? []) as unknown as {
    slug: string;
    published_at: string;
    updated_at: string;
    author: { username: string } | null;
  }[];
  const members = new Map<string, string | null>();
  for (const row of streamers.data ?? []) members.set(row.username, row.updated_at);
  for (const row of postRows)
    if (row.author && !members.has(row.author.username)) members.set(row.author.username, null);
  return {
    posts: postRows.map((row) => ({
      slug: row.slug,
      lastmod: row.updated_at > row.published_at ? row.updated_at : row.published_at,
    })),
    threads: (threads.data ?? []).map((row) => ({ slug: row.slug, lastmod: row.updated_at })),
    members: [...members].map(([username, lastmod]) => ({ username, lastmod })),
  };
});

export const getForum = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const [threads, categories, censor] = await Promise.all([
    db
      .from("threads")
      .select(threadFields)
      .eq("status", "visible")
      .order("is_pinned", { ascending: false })
      .order("updated_at", { ascending: false }),
    db.from("categories").select("*").eq("kind", "forum").order("position"),
    loadCensor(db),
  ]);
  fail(threads.error);
  fail(categories.error);
  return {
    threads: ((threads.data ?? []) as unknown as Thread[]).map(cleanThread(censor)),
    categories: (categories.data ?? []) as Category[],
  };
});

export const getThread = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(120) }))
  .handler(async ({ data: input }) => {
    const db = client();
    const [{ data, error }, censor] = await Promise.all([
      db
        .from("threads")
        .select(threadFields)
        .eq("slug", input.slug)
        .in("status", ["visible", "archived"])
        .maybeSingle(),
      loadCensor(db),
    ]);
    fail(error);
    if (!data) throw notFound();
    const thread = data;
    const replies = await db
      .from("replies")
      .select(`thread_id,${messageFields},score:reply_score`)
      .eq("thread_id", thread.id)
      .eq("status", "visible")
      .order("created_at");
    fail(replies.error);
    return {
      thread: cleanThread(censor)(thread as unknown as Thread),
      replies: ((replies.data ?? []) as unknown as Reply[]).map(cleanMessage(censor)),
    };
  });

export const getPublicProfile = createServerFn({ method: "GET" })
  .inputValidator(z.object({ username: z.string().min(3).max(30) }))
  .handler(async ({ data: input }) => {
    const db = client();
    const [{ data, error }, censor] = await Promise.all([
      db
        .from("profiles")
        .select(
          `${profileWithLinksFields},custom_css:active_custom_css,tag:streamer_tags!streamer_tags_profile_id_fkey(profile_id,name,active_logo)`,
        )
        .eq("username", input.username)
        .maybeSingle(),
      loadCensor(db),
    ]);
    fail(error);
    if (!data) throw notFound();
    const profile = data as unknown as Profile;
    const [posts, threads, schedule] = await Promise.all([
      db
        .from("posts")
        .select(postFields)
        .eq("author_id", profile.id)
        .eq("status", "published")
        .lte("published_at", new Date().toISOString())
        .order("published_at", { ascending: false }),
      db
        .from("threads")
        .select(threadFields)
        .eq("author_id", profile.id)
        .eq("status", "visible")
        .order("updated_at", { ascending: false }),
      loadSchedule(db, profile.id, profile.timezone ?? null, censor),
    ]);
    fail(posts.error);
    fail(threads.error);
    return {
      profile: cleanProfile(censor)(sortLinks(profile)),
      schedule,
      posts: ((posts.data ?? []) as unknown as Post[]).map(cleanPost(censor)),
      threads: ((threads.data ?? []) as unknown as Thread[]).map(cleanThread(censor)),
    };
  });

export const createBlogPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(postInput)
  .handler(async ({ data, context }) => {
    await requireStreamer(context.supabase, context.userId);
    return insertWithSlug(data.title, (slug) =>
      context.supabase
        .from("posts")
        .insert({
          author_id: context.userId,
          category_id: data.categoryId,
          title: data.title,
          slug,
          excerpt: data.excerpt,
          content: data.content,
          cover_image_url: data.coverImageUrl || null,
          status: data.status,
          published_at: data.publishAt ?? null,
        })
        .select("id,slug,status,published_at")
        .single(),
    );
  });

export const updateBlogPost = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(postInput.extend({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await requireStreamer(context.supabase, context.userId);
    const { data: post, error } = await context.supabase
      .from("posts")
      .update({
        category_id: data.categoryId,
        title: data.title,
        excerpt: data.excerpt,
        content: data.content,
        cover_image_url: data.coverImageUrl || null,
        status: data.status,
        published_at: data.publishAt ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", data.id)
      .eq("author_id", context.userId)
      .select("id,slug,status,published_at")
      .single();
    fail(error);
    return required(post);
  });

export const createForumThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(threadInput)
  .handler(async ({ data, context }) => {
    return insertWithSlug<{ id: string; slug: string }>(data.title, (slug) =>
      context.supabase
        .from("threads")
        .insert({
          title: data.title,
          body: data.body,
          category_id: data.categoryId,
          author_id: context.userId,
          slug,
        })
        .select("id,slug")
        .single(),
    );
  });

export const createPostComment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ postId: z.string().uuid(), content: messageInput.shape.content.max(3000) }),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("comments")
      .insert({ post_id: data.postId, author_id: context.userId, content: data.content });
    fail(error);
    return { success: true };
  });

export const createThreadReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ threadId: z.string().uuid(), content: messageInput.shape.content }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("replies")
      .insert({ thread_id: data.threadId, author_id: context.userId, content: data.content });
    fail(error);
    return { success: true };
  });

export const gameHubQuery = (slug: string) =>
  queryOptions({ queryKey: ["game-hub", slug], queryFn: () => getGameHub({ data: { slug } }) });

export const streamersQuery = () =>
  queryOptions({ queryKey: ["streamers"], queryFn: () => getStreamers() });

export const liveQuery = () =>
  queryOptions({ queryKey: ["live"], queryFn: () => getLiveStreams() });

export const homeQuery = () =>
  queryOptions({ queryKey: ["community-home"], queryFn: () => getCommunityHome() });

export const blogQuery = () => queryOptions({ queryKey: ["blog"], queryFn: () => getBlogPosts() });

export const postQuery = (slug: string) =>
  queryOptions({ queryKey: ["post", slug], queryFn: () => getPost({ data: { slug } }) });

export const forumQuery = () => queryOptions({ queryKey: ["forum"], queryFn: () => getForum() });

export const threadQuery = (slug: string) =>
  queryOptions({ queryKey: ["thread", slug], queryFn: () => getThread({ data: { slug } }) });

export const profileQuery = (username: string) =>
  queryOptions({
    queryKey: ["public-profile", username],
    queryFn: () => getPublicProfile({ data: { username } }),
  });
