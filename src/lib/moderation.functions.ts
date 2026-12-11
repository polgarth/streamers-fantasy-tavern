import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { bannedWordInput } from "@/lib/validation";
import { slugify } from "@/lib/format";
import type { Category, Profile, Report, ReportTarget, Sanction } from "@/lib/community-types";
import type { AppRole } from "@/lib/permissions";
import { fail, forgetCensor, requireAdmin, requireModerator } from "@/lib/community-db";

export const getModerationData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireModerator(context.supabase, context.userId);
    const [reports, sanctions, profiles] = await Promise.all([
      context.supabase
        .from("reports")
        .select(
          "id,reporter_id,target_type,target_id,reason,details,status,created_at,reporter:profiles!reports_reporter_id_fkey(display_name,username,avatar_url,role,is_live)",
        )
        .order("created_at", { ascending: false }),
      context.supabase
        .from("user_sanctions")
        .select("id,user_id,kind,reason,expires_at,created_at")
        .order("created_at", { ascending: false }),
      context.supabase
        .from("profiles")
        .select("id,username,display_name,bio,avatar_url,stream_url,is_live,created_at")
        .order("display_name"),
    ]);
    fail(reports.error);
    fail(sanctions.error);
    fail(profiles.error);

    const reportRows = (reports.data ?? []) as unknown as Report[];
    const missingId = "00000000-0000-0000-0000-000000000000";
    const idsFor = (type: Report["target_type"]) => {
      const ids = reportRows
        .filter((report) => report.target_type === type)
        .map((report) => report.target_id);
      return ids.length ? ids : [missingId];
    };
    const [postTargets, commentTargets, threadTargets, replyTargets] = await Promise.all([
      context.supabase
        .from("posts")
        .select("id,title,content,slug,status")
        .in("id", idsFor("post")),
      context.supabase.from("comments").select("id,content,status").in("id", idsFor("comment")),
      context.supabase
        .from("threads")
        .select("id,title,body,slug,status")
        .in("id", idsFor("thread")),
      context.supabase.from("replies").select("id,content,status").in("id", idsFor("reply")),
    ]);
    fail(postTargets.error);
    fail(commentTargets.error);
    fail(threadTargets.error);
    fail(replyTargets.error);

    const targets = new Map<string, ReportTarget>();
    for (const target of postTargets.data ?? [])
      targets.set(`post:${target.id}`, {
        title: target.title,
        content: target.content,
        slug: target.slug,
        status: target.status as ReportTarget["status"],
      });
    for (const target of commentTargets.data ?? [])
      targets.set(`comment:${target.id}`, {
        title: null,
        content: target.content,
        slug: null,
        status: target.status as ReportTarget["status"],
      });
    for (const target of threadTargets.data ?? [])
      targets.set(`thread:${target.id}`, {
        title: target.title,
        content: target.body,
        slug: target.slug,
        status: target.status as ReportTarget["status"],
      });
    for (const target of replyTargets.data ?? [])
      targets.set(`reply:${target.id}`, {
        title: null,
        content: target.content,
        slug: null,
        status: target.status as ReportTarget["status"],
      });

    return {
      reports: reportRows.map((report) => ({
        ...report,
        target: targets.get(`${report.target_type}:${report.target_id}`) ?? null,
      })),
      sanctions: (sanctions.data ?? []) as Sanction[],
      profiles: (profiles.data ?? []) as Profile[],
    };
  });

export const getAdminData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context.supabase, context.userId);
    const [profiles, roles, categories, sanctions] = await Promise.all([
      context.supabase
        .from("profiles")
        .select("id,username,display_name,bio,avatar_url,stream_url,is_live,created_at")
        .order("display_name"),
      context.supabase.from("user_roles").select("user_id,role"),
      context.supabase.from("categories").select("*").order("position"),
      context.supabase
        .from("user_sanctions")
        .select("id,user_id,kind,reason,expires_at,created_at")
        .in("kind", ["mute", "ban"])
        .or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`),
    ]);
    fail(profiles.error);
    fail(roles.error);
    fail(categories.error);
    fail(sanctions.error);
    return {
      profiles: (profiles.data ?? []) as Profile[],
      roles: roles.data ?? [],
      categories: (categories.data ?? []) as Category[],
      activeSanctions: (sanctions.data ?? []) as Sanction[],
    };
  });

export const reportContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      targetType: z.enum(["post", "comment", "thread", "reply"]),
      targetId: z.string().uuid(),
      reason: z.string().trim().min(3).max(100),
      details: z.string().trim().max(1000),
    }),
  )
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
    await requireModerator(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("reports")
      .update({
        status: data.status,
        resolved_by: context.userId,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", data.id);
    fail(error);
    return { success: true };
  });

/** The table behind each kind of content a moderator can act on. */
const contentTables = {
  post: "posts",
  comment: "comments",
  thread: "threads",
  reply: "replies",
} as const;

export const moderateContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      targetType: z.enum(["post", "comment", "thread", "reply"]),
      targetId: z.string().uuid(),
      action: z.enum(["hide", "restore", "delete"]),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireModerator(context.supabase, context.userId);
    // Moderators archive or hide forum threads; only administrators delete them.
    if (data.action === "delete" && data.targetType === "thread")
      await requireAdmin(context.supabase, context.userId);
    const table = contentTables[data.targetType];
    if (data.action === "delete") {
      fail((await context.supabase.from(table).delete().eq("id", data.targetId)).error);
    } else {
      // Restoring puts a blog post back to published, anything else to visible.
      const status =
        data.action === "hide" ? "hidden" : data.targetType === "post" ? "published" : "visible";
      fail((await context.supabase.from(table).update({ status }).eq("id", data.targetId)).error);
    }
    return { success: true };
  });

export const moderateThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), isPinned: z.boolean(), isLocked: z.boolean() }))
  .handler(async ({ data, context }) => {
    await requireModerator(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("threads")
      .update({ is_pinned: data.isPinned, is_locked: data.isLocked })
      .eq("id", data.id);
    fail(error);
    return { success: true };
  });

/** Archive a forum thread (out of the lists, read-only) or bring it back. Moderators and administrators. */
export const archiveThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid(), archived: z.boolean() }))
  .handler(async ({ data, context }) => {
    await requireModerator(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("threads")
      .update({ status: data.archived ? "archived" : "visible" })
      .eq("id", data.id);
    fail(error);
    return { success: true };
  });

/** Delete a forum thread with its replies and votes. Administrators only (the database checks it too). */
export const deleteThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const { data: deleted, error } = await context.supabase
      .from("threads")
      .delete()
      .eq("id", data.id)
      .select("id");
    fail(error);
    if (!deleted?.length) throw new Error("This discussion couldn't be deleted");
    return { success: true };
  });

export const editModeratedContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      targetType: z.enum(["post", "comment", "thread", "reply"]),
      targetId: z.string().uuid(),
      content: z.string().trim().min(1).max(30000),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireModerator(context.supabase, context.userId);
    // Threads keep their text in "body" and are timestamped by a trigger.
    const { error } =
      data.targetType === "thread"
        ? await context.supabase
            .from("threads")
            .update({ body: data.content })
            .eq("id", data.targetId)
        : await context.supabase
            .from(contentTables[data.targetType])
            .update({ content: data.content, updated_at: new Date().toISOString() })
            .eq("id", data.targetId);
    fail(error);
    return { success: true };
  });

export const issueUserSanction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      userId: z.string().uuid(),
      kind: z.enum(["warning", "mute", "ban"]),
      reason: z.string().trim().min(3).max(500),
      // 1–30 days; null means for good (administrators only). Ignored for warnings.
      days: z.number().int().min(1).max(30).nullable(),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireModerator(context.supabase, context.userId);
    // The database enforces the rest: not yourself, staff only by an
    // administrator, for good only by an administrator, at most 30 days.
    const expiresAt =
      data.kind === "warning" || data.days === null
        ? null
        : new Date(Date.now() + data.days * 86400000).toISOString();
    const { error } = await context.supabase.from("user_sanctions").insert({
      user_id: data.userId,
      moderator_id: context.userId,
      kind: data.kind,
      reason: data.reason,
      expires_at: expiresAt,
    });
    fail(error);
    return { success: true };
  });

/** Lifts a mute or ban early (administrators only; a lifted ban lets the member sign in again). */
export const liftUserSanction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sanctionId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("user_sanctions")
      .delete()
      .eq("id", data.sanctionId);
    fail(error);
    return { success: true };
  });

export const assignUserRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      userId: z.string().uuid(),
      role: z.enum(["user", "streamer", "creator", "moderator", "admin"]),
    }),
  )
  .handler(async ({ data, context }) => {
    // One step in the database: swaps the role and ends a live stream the new role can't have.
    const { error } = await context.supabase.rpc("set_member_role", {
      _user_id: data.userId,
      _role: data.role as AppRole,
    });
    fail(error);
    return { success: true };
  });

export const saveCategory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid().optional(),
      name: z.string().trim().min(2).max(60),
      description: z.string().trim().max(240),
      kind: z.enum(["blog", "forum"]),
      position: z.number().int().min(0).max(999),
    }),
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context.supabase, context.userId);
    const values = {
      name: data.name,
      description: data.description,
      kind: data.kind,
      position: data.position,
      slug: slugify(data.name),
    };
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
    await requireAdmin(context.supabase, context.userId);
    const { error } = await context.supabase.from("categories").delete().eq("id", data.id);
    fail(error);
    return { success: true };
  });

export const getBannedWords = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireModerator(context.supabase, context.userId);
    const { data, error } = await context.supabase
      .from("banned_words")
      .select("id,word")
      .order("word");
    fail(error);
    return data ?? [];
  });

export const addBannedWord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(bannedWordInput)
  .handler(async ({ data, context }) => {
    await requireModerator(context.supabase, context.userId);
    const { error } = await context.supabase
      .from("banned_words")
      .insert({ word: data.word, created_by: context.userId });
    if (error?.code === "23505") throw new Error(`"${data.word}" is already on the list`);
    fail(error);
    forgetCensor();
    return { success: true };
  });

export const removeBannedWord = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    await requireModerator(context.supabase, context.userId);
    const { error } = await context.supabase.from("banned_words").delete().eq("id", data.id);
    fail(error);
    forgetCensor();
    return { success: true };
  });

export const bannedWordsQuery = () =>
  queryOptions({ queryKey: ["banned-words"], queryFn: () => getBannedWords() });

export const moderationQuery = () =>
  queryOptions({ queryKey: ["moderation"], queryFn: () => getModerationData() });

export const adminQuery = () =>
  queryOptions({ queryKey: ["admin"], queryFn: () => getAdminData() });
