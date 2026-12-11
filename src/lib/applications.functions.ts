import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fail, requireAdmin } from "@/lib/community-db";
import {
  applicationInput,
  retryDate,
  type AdminApplication,
  type AdminNotification,
  type ApplicationKind,
  type ApplicationStatus,
  type MyApplication,
} from "@/lib/applications";

export const getMyApplication = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyApplication> => {
    const db = context.supabase;
    const [roles, latest] = await Promise.all([
      db.from("user_roles").select("role").eq("user_id", context.userId),
      db
        .from("streamer_applications")
        .select("kind,status,links,about,created_at,reviewed_at")
        .eq("user_id", context.userId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    fail(roles.error);
    fail(latest.error);
    const row = latest.data;
    return {
      signedIn: true,
      isStreamer: (roles.data ?? []).some(
        (item) => item.role === "streamer" || item.role === "creator" || item.role === "admin",
      ),
      latest: row
        ? {
            kind: row.kind as ApplicationKind,
            status: row.status as ApplicationStatus,
            links: row.links,
            about: row.about,
            createdAt: row.created_at,
            reviewedAt: row.reviewed_at,
          }
        : null,
      retryAt: row?.status === "rejected" && row.reviewed_at ? retryDate(row.reviewed_at) : null,
    };
  });

export const submitStreamerApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(applicationInput)
  .handler(async ({ data, context }) => {
    // The database checks role, restrictions, one open application and the 7-day wait.
    const { error } = await context.supabase.from("streamer_applications").insert({
      user_id: context.userId,
      kind: data.kind,
      links: data.links,
      about: data.about,
    });
    fail(error);
    return { submitted: true };
  });

export const getStreamerApplications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminApplication[]> => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const { data, error } = await db
      .from("streamer_applications")
      .select("id,user_id,kind,status,links,about,created_at,reviewed_at")
      .order("created_at", { ascending: false })
      .limit(50);
    fail(error);
    const rows = data ?? [];
    const ids = [...new Set(rows.map((row) => row.user_id))];
    const profiles = ids.length
      ? await db.from("profiles").select("id,username,display_name,avatar_url").in("id", ids)
      : { data: [], error: null };
    fail(profiles.error);
    const byId = new Map((profiles.data ?? []).map((profile) => [profile.id, profile]));
    return rows.map((row) => {
      const member = byId.get(row.user_id);
      return {
        id: row.id,
        kind: row.kind as ApplicationKind,
        status: row.status as ApplicationStatus,
        links: row.links,
        about: row.about,
        createdAt: row.created_at,
        reviewedAt: row.reviewed_at,
        member: member
          ? {
              id: member.id,
              username: member.username,
              displayName: member.display_name,
              avatarUrl: member.avatar_url,
            }
          : null,
      };
    });
  });

export const reviewStreamerApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ applicationId: z.string().uuid(), approve: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("review_streamer_application", {
      _application_id: data.applicationId,
      _approve: data.approve,
    });
    fail(error);
    return { approved: data.approve };
  });

export const getAdminNotifications = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ items: AdminNotification[]; unread: number }> => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const [items, unread] = await Promise.all([
      db
        .from("admin_notifications")
        .select("id,kind,title,body,link,read_at,created_at")
        .order("created_at", { ascending: false })
        .limit(20),
      db
        .from("admin_notifications")
        .select("id", { count: "exact", head: true })
        .is("read_at", null),
    ]);
    fail(items.error);
    fail(unread.error);
    return {
      items: (items.data ?? []).map((row) => ({
        id: row.id,
        kind: row.kind,
        title: row.title,
        body: row.body,
        link: row.link,
        readAt: row.read_at,
        createdAt: row.created_at,
      })),
      unread: unread.count ?? 0,
    };
  });

export const markAdminNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ ids: z.array(z.string().uuid()).max(100).optional() }))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    let query = db
      .from("admin_notifications")
      .update({ read_at: new Date().toISOString() })
      .is("read_at", null);
    if (data.ids) query = query.in("id", data.ids);
    const { error } = await query;
    fail(error);
    return { done: true };
  });

export const myApplicationQuery = () =>
  queryOptions({ queryKey: ["my-application"], queryFn: () => getMyApplication() });
export const streamerApplicationsQuery = () =>
  queryOptions({ queryKey: ["streamer-applications"], queryFn: () => getStreamerApplications() });
export const adminNotificationsQuery = () =>
  queryOptions({
    queryKey: ["admin-notifications"],
    queryFn: () => getAdminNotifications(),
    refetchInterval: 60_000,
  });
