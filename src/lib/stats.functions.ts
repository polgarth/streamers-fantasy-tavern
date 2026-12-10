import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { recordProfileVisit, statsEnv } from "@/lib/visit-tracking";
import { fail } from "@/lib/community-db";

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
  .inputValidator(
    z.object({ days: z.number().int().min(1).max(366), profileId: z.string().uuid().optional() }),
  )
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase.rpc("get_profile_stats", {
      p_profile_id: data.profileId ?? context.userId,
      p_days: data.days,
    });
    fail(error);
    return {
      days: (rows ?? []).map((row) => ({
        day: row.day,
        visits: row.views,
        unique: row.unique_visitors,
      })),
    };
  });

/** Administrators: streamer profiles ranked by visits. */
export const getProfileStatsRanking = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ days: z.number().int().min(1).max(366) }))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase.rpc("get_profile_stats_ranking", {
      p_days: data.days,
    });
    fail(error);
    return (rows ?? []).map((row) => ({
      profileId: row.profile_id,
      username: row.username,
      displayName: row.display_name,
      visits: Number(row.views),
      unique: Number(row.unique_visitors),
    }));
  });

/** Admin-only visit statistics: one row per day (Polish time), oldest first, plus crawler totals. */
export const getSiteStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ days: z.number().int().min(1).max(366) }))
  .handler(async ({ context, data }) => {
    const [days, bots] = await Promise.all([
      context.supabase.rpc("get_site_stats", { p_days: data.days }),
      context.supabase.rpc("get_site_bot_stats", { p_days: data.days }),
    ]);
    fail(days.error);
    fail(bots.error);
    return {
      days: (days.data ?? []).map((row) => ({
        day: row.day,
        visits: row.page_views,
        unique: row.unique_visitors,
        bots: row.bot_views,
      })),
      bots: (bots.data ?? []).map((row) => ({ bot: row.bot, views: Number(row.views) })),
    };
  });

export const profileStatsQuery = (days: number, profileId?: string) =>
  queryOptions({
    queryKey: ["profile-stats", profileId ?? "me", days],
    queryFn: () => getProfileStats({ data: { days, profileId } }),
    refetchInterval: 60_000,
  });

export const profileStatsRankingQuery = (days: number) =>
  queryOptions({
    queryKey: ["profile-stats-ranking", days],
    queryFn: () => getProfileStatsRanking({ data: { days } }),
  });

export const siteStatsQuery = (days: number) =>
  queryOptions({
    queryKey: ["site-stats", days],
    queryFn: () => getSiteStats({ data: { days } }),
    refetchInterval: 30_000,
  });
