import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { messageInput, postInput, profileSchema, threadInput } from "@/lib/validation";
import { slugify } from "@/lib/format";
import type { Account, Category, Comment, Post, Profile, Reply, Report, ReportTarget, Sanction, Thread } from "@/lib/community-types";
import type { AppRole } from "@/lib/permissions";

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

const postFields = "id,author_id,category_id,title,slug,excerpt,content,cover_image_url,status,created_at,author:profiles(display_name,username,avatar_url),category:categories(name,slug)";
const threadFields = "id,category_id,author_id,title,slug,body,status,is_pinned,is_locked,created_at,updated_at,author:profiles(display_name,username,avatar_url),category:categories(name,slug),replies(count)";

export const getCommunityHome = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const [posts, threads, categories, live] = await Promise.all([
    db.from("posts").select(postFields).eq("status", "published").order("created_at", { ascending: false }).limit(3),
    db.from("threads").select(threadFields).eq("status", "visible").order("is_pinned", { ascending: false }).order("updated_at", { ascending: false }).limit(4),
    db.from("categories").select("*").order("position"),
    db.from("profiles").select("id,username,display_name,bio,avatar_url,stream_url,is_live,created_at").eq("is_live", true).limit(4),
  ]);
  fail(posts.error); fail(threads.error); fail(categories.error); fail(live.error);
  return {
    posts: (posts.data ?? []) as unknown as Post[],
    threads: (threads.data ?? []) as unknown as Thread[],
    categories: (categories.data ?? []) as Category[],
    live: (live.data ?? []) as Profile[],
  };
});

export const getBlogPosts = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const [{ data, error }, categories] = await Promise.all([
    db.from("posts").select(postFields).eq("status", "published").order("created_at", { ascending: false }),
    db.from("categories").select("*").eq("kind", "blog").order("position"),
  ]);
  fail(error); fail(categories.error);
  return { posts: (data ?? []) as unknown as Post[], categories: (categories.data ?? []) as Category[] };
});

export const getPost = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(100) }))
  .handler(async ({ data: input }) => {
    const db = client();
    const { data, error } = await db.from("posts").select(postFields).eq("slug", input.slug).eq("status", "published").single();
    fail(error);
    const post = required(data);
    const comments = await db.from("comments").select("id,post_id,author_id,content,status,created_at,author:profiles(display_name,username,avatar_url)").eq("post_id", post.id).eq("status", "visible").order("created_at");
    fail(comments.error);
    return { post: post as unknown as Post, comments: (comments.data ?? []) as unknown as Comment[] };
  });

export const getForum = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  const [threads, categories] = await Promise.all([
    db.from("threads").select(threadFields).eq("status", "visible").order("is_pinned", { ascending: false }).order("updated_at", { ascending: false }),
    db.from("categories").select("*").eq("kind", "forum").order("position"),
  ]);
  fail(threads.error); fail(categories.error);
  return { threads: (threads.data ?? []) as unknown as Thread[], categories: (categories.data ?? []) as Category[] };
});

export const getThread = createServerFn({ method: "GET" })
  .inputValidator(z.object({ slug: z.string().min(1).max(120) }))
  .handler(async ({ data: input }) => {
    const db = client();
    const { data, error } = await db.from("threads").select(threadFields).eq("slug", input.slug).eq("status", "visible").single();
    fail(error);
    const thread = required(data);
    const replies = await db.from("replies").select("id,thread_id,author_id,content,status,created_at,author:profiles(display_name,username,avatar_url)").eq("thread_id", thread.id).eq("status", "visible").order("created_at");
    fail(replies.error);
    return { thread: thread as unknown as Thread, replies: (replies.data ?? []) as unknown as Reply[] };
  });

export const getPublicProfile = createServerFn({ method: "GET" })
  .inputValidator(z.object({ username: z.string().min(3).max(30) }))
  .handler(async ({ data: input }) => {
    const db = client();
    const { data, error } = await db.from("profiles").select("id,username,display_name,bio,avatar_url,stream_url,is_live,created_at").eq("username", input.username).single();
    fail(error);
    const profile = required(data);
    const [posts, threads] = await Promise.all([
      db.from("posts").select(postFields).eq("author_id", profile.id).eq("status", "published").order("created_at", { ascending: false }),
      db.from("threads").select(threadFields).eq("author_id", profile.id).eq("status", "visible").order("updated_at", { ascending: false }),
    ]);
    return { profile: profile as Profile, posts: (posts.data ?? []) as unknown as Post[], threads: (threads.data ?? []) as unknown as Thread[] };
  });

export const getMyAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Account> => {
    const [{ data: profile, error }, roles] = await Promise.all([
      context.supabase.from("profiles").select("id,username,display_name,bio,avatar_url,stream_url,is_live,created_at").eq("id", context.userId).single(),
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
    ]);
    fail(error); fail(roles.error);
    return { userId: context.userId, profile: required(profile) as Profile, roles: (roles.data ?? []).map((row) => row.role) };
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
      context.supabase.from("reports").select("id,reporter_id,target_type,target_id,reason,details,status,created_at,reporter:profiles!reports_reporter_id_fkey(display_name,username,avatar_url)").order("created_at", { ascending: false }),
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
      stream_url: data.streamUrl || null,
      is_live: data.isLive,
      updated_at: new Date().toISOString(),
    }).eq("id", context.userId).select("id,username,display_name,bio,avatar_url,stream_url,is_live,created_at").single();
    fail(error);
    return required(profile) as Profile;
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
    const slug = `${slugify(data.title)}-${crypto.randomUUID().slice(0, 8)}`;
    const { data: post, error } = await context.supabase.from("posts").insert({
      author_id: context.userId,
      category_id: data.categoryId,
      title: data.title,
      slug,
      excerpt: data.excerpt,
      content: data.content,
      cover_image_url: data.coverImageUrl || null,
      status: data.status,
    }).select("id,slug,status").single();
    fail(error);
    return required(post);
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
      updated_at: new Date().toISOString(),
    }).eq("id", data.id).eq("author_id", context.userId).select("id,slug,status").single();
    fail(error);
    return required(post);
  });

export const createForumThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(threadInput)
  .handler(async ({ data, context }) => {
    const slug = `${slugify(data.title)}-${crypto.randomUUID().slice(0, 8)}`;
    const { data: thread, error } = await context.supabase.from("threads").insert({ title: data.title, body: data.body, category_id: data.categoryId, author_id: context.userId, slug }).select("id,slug").single();
    fail(error);
    return required(thread);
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

export const homeQuery = () => queryOptions({ queryKey: ["community-home"], queryFn: () => getCommunityHome() });
export const blogQuery = () => queryOptions({ queryKey: ["blog"], queryFn: () => getBlogPosts() });
export const postQuery = (slug: string) => queryOptions({ queryKey: ["post", slug], queryFn: () => getPost({ data: { slug } }) });
export const forumQuery = () => queryOptions({ queryKey: ["forum"], queryFn: () => getForum() });
export const threadQuery = (slug: string) => queryOptions({ queryKey: ["thread", slug], queryFn: () => getThread({ data: { slug } }) });
export const profileQuery = (username: string) => queryOptions({ queryKey: ["public-profile", username], queryFn: () => getPublicProfile({ data: { username } }) });
export const studioQuery = () => queryOptions({ queryKey: ["studio"], queryFn: () => getStudioData() });
export const moderationQuery = () => queryOptions({ queryKey: ["moderation"], queryFn: () => getModerationData() });
export const adminQuery = () => queryOptions({ queryKey: ["admin"], queryFn: () => getAdminData() });
