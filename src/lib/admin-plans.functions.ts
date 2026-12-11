// Administrators give plans (Monthly / 3 months / Yearly) and look after
// content creators. The database checks the administrator role
// (drizzle/migrations/0046_admin_tier_grants.sql).
import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fail, requireAdmin } from "@/lib/community-db";
import type { PremiumTerm } from "@/lib/premium";
import type { SharedContent } from "@/lib/shared-content";
import type { StreamPlatform } from "@/lib/streaming";

export const planDurations = ["1m", "3m", "12m", "forever"] as const;
export type PlanDuration = (typeof planDurations)[number];
export const planDurationLabels: Record<PlanDuration, string> = {
  "1m": "for 1 month",
  "3m": "for 3 months",
  "12m": "for 1 year",
  forever: "for good",
};

/** When a plan given now for `duration` ends; null means it never does. */
export function planEnd(duration: PlanDuration, now = new Date()): string | null {
  if (duration === "forever") return null;
  const end = new Date(now);
  end.setUTCMonth(end.getUTCMonth() + { "1m": 1, "3m": 3, "12m": 12 }[duration]);
  return end.toISOString();
}

export type AdminPlan = {
  id: string;
  userId: string;
  username: string;
  displayName: string;
  term: PremiumTerm;
  startsAt: string;
  /** null = for good. */
  endsAt: string | null;
  source: "payment" | "manual";
};

export const getAdminPlans = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminPlan[]> => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const { data, error } = await db
      .from("premium_periods")
      .select("id,user_id,term_months,starts_at,ends_at,source")
      .gt("ends_at", new Date().toISOString())
      .order("starts_at", { ascending: false })
      .limit(200);
    fail(error);
    const rows = data ?? [];
    const ids = [...new Set(rows.map((row) => row.user_id))];
    const people = ids.length
      ? await db.from("profiles").select("id,username,display_name").in("id", ids)
      : { data: [], error: null };
    fail(people.error);
    const byId = new Map((people.data ?? []).map((person) => [person.id, person]));
    return rows.flatMap((row) => {
      const person = byId.get(row.user_id);
      if (!person) return [];
      // Plans given for good end at Postgres 'infinity'.
      const forever = !Number.isFinite(Date.parse(row.ends_at));
      return [
        {
          id: row.id,
          userId: row.user_id,
          username: person.username,
          displayName: person.display_name,
          term: row.term_months as PremiumTerm,
          startsAt: row.starts_at,
          endsAt: forever ? null : row.ends_at,
          source: row.source === "payment" ? "payment" : "manual",
        },
      ];
    });
  });

export const adminPlansQuery = () =>
  queryOptions({ queryKey: ["admin-plans"], queryFn: () => getAdminPlans() });

export const adminGrantPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      userId: z.string().uuid(),
      term: z.union([z.literal(1), z.literal(3), z.literal(12)]),
      duration: z.enum(planDurations),
    }),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("admin_grant_plan", {
      _user_id: data.userId,
      _term: data.term,
      _ends_at: planEnd(data.duration),
    });
    fail(error);
    return { given: true };
  });

export const adminEndPlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ periodId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("admin_end_plan", { _period_id: data.periodId });
    fail(error);
    return { ended: true };
  });

export type AdminCreator = {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  isLive: boolean;
  joinedAt: string;
  links: { platform: StreamPlatform; url: string }[];
  shared: SharedContent[];
  sharedTotal: number;
};

/** Everyone with the Content creator rank, with their channels and latest shared links. */
export const getAdminCreators = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminCreator[]> => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const { data: roles, error } = await db
      .from("user_roles")
      .select("user_id")
      .eq("role", "creator");
    fail(error);
    const ids = (roles ?? []).map((row) => row.user_id);
    if (!ids.length) return [];
    const [profiles, links, shared] = await Promise.all([
      db
        .from("profiles")
        .select("id,username,display_name,avatar_url,is_live,created_at")
        .in("id", ids)
        .order("display_name"),
      db
        .from("stream_links")
        .select("profile_id,platform,url,position")
        .in("profile_id", ids)
        .order("position"),
      db
        .from("shared_content")
        .select("id,profile_id,url,platform,title,note,thumbnail_url,created_at")
        .in("profile_id", ids)
        .order("created_at", { ascending: false })
        .limit(500),
    ]);
    fail(profiles.error);
    fail(links.error);
    fail(shared.error);
    return (profiles.data ?? []).map((person) => {
      const mine = (shared.data ?? []).filter((row) => row.profile_id === person.id);
      return {
        id: person.id,
        username: person.username,
        displayName: person.display_name,
        avatarUrl: person.avatar_url,
        isLive: person.is_live,
        joinedAt: person.created_at,
        links: (links.data ?? [])
          .filter((row) => row.profile_id === person.id)
          .map((row) => ({ platform: row.platform as StreamPlatform, url: row.url })),
        shared: mine.slice(0, 3).map(({ profile_id: _owner, ...row }) => row as SharedContent),
        sharedTotal: mine.length,
      };
    });
  });

export const adminCreatorsQuery = () =>
  queryOptions({ queryKey: ["admin-creators"], queryFn: () => getAdminCreators() });
