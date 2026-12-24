import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { queryOptions } from "@tanstack/react-query";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { liveStatusInput, profileSchema, streamLinksInput } from "@/lib/validation";
import { detectPlatform } from "@/lib/streaming";
import type { Account, Category, Post, Profile, Restriction } from "@/lib/community-types";
import { isPremiumFeature, periodEnd, type PremiumFeature, type PremiumTerm } from "@/lib/premium";
import {
  fail,
  postFields,
  profileFields,
  profileWithLinksFields,
  requireStreamer,
  required,
  sortLinks,
  type AuthedClient,
} from "@/lib/community-db";
import { removeTagLogoFiles } from "@/lib/tags.functions";
import { notifyLiveFollowers } from "@/lib/push.functions";
import { releaseTwitch } from "@/lib/twitch-sync";
import type { NitroRequest } from "@/lib/visit-tracking";

export const getMyAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Account> => {
    const [{ data: profile, error }, roles, restriction] = await Promise.all([
      context.supabase
        .from("profiles")
        .select(profileWithLinksFields)
        .eq("id", context.userId)
        .single(),
      context.supabase.from("user_roles").select("role").eq("user_id", context.userId),
      context.supabase.rpc("my_restriction"),
    ]);
    fail(error);
    fail(roles.error);
    fail(restriction.error);
    const active = restriction.data?.[0];
    return {
      userId: context.userId,
      profile: sortLinks(required(profile) as unknown as Profile),
      roles: (roles.data ?? []).map((row) => row.role),
      restriction: active
        ? {
            kind: active.kind as Restriction["kind"],
            expiresAt: active.expires_at,
            reason: active.reason,
          }
        : null,
    };
  });

/** Streamers you follow, by username, with their tag name if they have one. */
/** Your conversations with every message in them, plus the members you blocked. */
async function privateMessages(db: AuthedClient, me: string) {
  const [conversations, blocks, reports] = await Promise.all([
    db.from("conversations").select("id,user_a,user_b,created_at").order("created_at"),
    db.from("user_blocks").select("blocked_id,created_at").eq("blocker_id", me).order("created_at"),
    db
      .from("message_reports")
      .select("reason,details,status,context,created_at")
      .eq("reporter_id", me)
      .order("created_at"),
  ]);
  fail(conversations.error);
  fail(blocks.error);
  fail(reports.error);
  const rows = conversations.data ?? [];
  const messages = rows.length
    ? await db
        .from("messages")
        .select("conversation_id,sender_id,body,created_at")
        .in(
          "conversation_id",
          rows.map((row) => row.id),
        )
        .order("created_at")
    : { data: [], error: null };
  fail(messages.error);
  const ids = [
    ...new Set([
      ...rows.flatMap((row) => [row.user_a, row.user_b]),
      ...(blocks.data ?? []).map((row) => row.blocked_id),
    ]),
  ];
  const people = ids.length
    ? await db.from("profiles").select("id,username").in("id", ids)
    : { data: [], error: null };
  fail(people.error);
  const name = new Map((people.data ?? []).map((row) => [row.id, row.username]));
  return {
    conversations: rows.map((row) => ({
      with: name.get(row.user_a === me ? row.user_b : row.user_a) ?? null,
      started_at: row.created_at,
      messages: (messages.data ?? [])
        .filter((message) => message.conversation_id === row.id)
        .map((message) => ({
          from: message.sender_id === me ? "you" : (name.get(message.sender_id) ?? null),
          body: message.body,
          sent_at: message.created_at,
        })),
    })),
    blockedMembers: (blocks.data ?? []).map((row) => ({
      username: name.get(row.blocked_id) ?? null,
      blocked_at: row.created_at,
    })),
    messagesReported: reports.data ?? [],
  };
}

async function followedStreamers(
  db: AuthedClient,
  rows: { tag_id: string; notify: boolean; created_at: string }[],
) {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.tag_id);
  const [people, tags] = await Promise.all([
    db.from("profiles").select("id,username").in("id", ids),
    db.from("streamer_tags").select("profile_id,name").in("profile_id", ids),
  ]);
  fail(people.error);
  fail(tags.error);
  const username = new Map((people.data ?? []).map((row) => [row.id, row.username]));
  const tag = new Map((tags.data ?? []).map((row) => [row.profile_id, row.name]));
  return rows.map((row) => ({
    streamer: username.get(row.tag_id) ?? null,
    tag: tag.get(row.tag_id) ?? null,
    notify: row.notify,
    followedAt: row.created_at,
  }));
}

/** Everything the database holds about the signed-in member (GDPR access and portability). */
export const exportMyData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = context.supabase;
    const id = context.userId;
    const [
      profile,
      roles,
      streamLinks,
      posts,
      comments,
      threads,
      replies,
      reports,
      premium,
      profileVisits,
      ownTag,
      follows,
      streamSlots,
      streamEvents,
      threadVotes,
      replyVotes,
      postLikes,
      frames,
      frameGifts,
      titles,
      sanctions,
      applications,
      pushDevices,
      twitch,
      shared,
      polls,
      pollVotes,
    ] = await Promise.all([
      db.from("profiles").select("*").eq("id", id).maybeSingle(),
      db.from("user_roles").select("role,created_at").eq("user_id", id),
      db
        .from("stream_links")
        .select("platform,url,position,created_at")
        .eq("profile_id", id)
        .order("position"),
      db
        .from("posts")
        .select(
          "title,slug,excerpt,content,cover_image_url,status,published_at,created_at,updated_at",
        )
        .eq("author_id", id)
        .order("created_at"),
      db
        .from("comments")
        .select("post_id,content,status,created_at")
        .eq("author_id", id)
        .order("created_at"),
      db
        .from("threads")
        .select("title,slug,body,status,created_at,updated_at")
        .eq("author_id", id)
        .order("created_at"),
      db
        .from("replies")
        .select("thread_id,content,status,created_at")
        .eq("author_id", id)
        .order("created_at"),
      db
        .from("reports")
        .select("target_type,target_id,reason,details,status,created_at")
        .eq("reporter_id", id)
        .order("created_at"),
      db
        .from("premium_periods")
        .select("term_months,starts_at,ends_at,source,created_at")
        .eq("user_id", id)
        .order("starts_at"),
      db.rpc("my_profile_stats"),
      db
        .from("streamer_tags")
        .select("name,logo_path,created_at,updated_at")
        .eq("profile_id", id)
        .maybeSingle(),
      db
        .from("tag_follows")
        .select("tag_id,notify,created_at")
        .eq("follower_id", id)
        .order("created_at"),
      db
        .from("stream_slots")
        .select("weekday,starts,ends,title,created_at")
        .eq("profile_id", id)
        .order("weekday"),
      db
        .from("stream_events")
        .select("kind,starts_at,ends_at,title,created_at")
        .eq("profile_id", id)
        .order("starts_at"),
      db
        .from("thread_votes")
        .select("value,created_at,thread:threads(title,slug)")
        .eq("user_id", id)
        .order("created_at"),
      db
        .from("reply_votes")
        .select("value,created_at,reply_id")
        .eq("user_id", id)
        .order("created_at"),
      db
        .from("post_likes")
        .select("created_at,post:posts(title,slug)")
        .eq("user_id", id)
        .order("created_at"),
      db.rpc("my_frames"),
      db.rpc("my_frame_gifts"),
      db
        .from("member_titles")
        .select("obtained_at,title:titles(name)")
        .eq("user_id", id)
        .order("obtained_at"),
      db
        .from("user_sanctions")
        .select("kind,reason,expires_at,created_at")
        .eq("user_id", id)
        .order("created_at"),
      db
        .from("streamer_applications")
        .select("links,about,status,created_at,reviewed_at")
        .eq("user_id", id)
        .order("created_at"),
      db
        .from("push_subscriptions")
        .select("created_at,last_success_at")
        .eq("user_id", id)
        .order("created_at"),
      db
        .from("twitch_connections")
        .select("login,display_name,connected_at")
        .eq("profile_id", id)
        .maybeSingle(),
      db
        .from("shared_content")
        .select("url,platform,title,note,thumbnail_url,created_at")
        .eq("profile_id", id)
        .order("created_at"),
      db
        .from("polls")
        .select(
          "question,details,multiple,allow_custom,anonymous,starts_at,ends_at,created_at,options:poll_options(label,custom)",
        )
        .eq("author_id", id)
        .order("created_at"),
      db
        .from("poll_votes")
        .select("created_at,answer:poll_options(label,poll:polls(question))")
        .eq("user_id", id)
        .order("created_at"),
    ]);
    for (const result of [
      profile,
      roles,
      streamLinks,
      posts,
      comments,
      threads,
      replies,
      premium,
      profileVisits,
      ownTag,
      follows,
      streamSlots,
      streamEvents,
      threadVotes,
      replyVotes,
      postLikes,
      frames,
      frameGifts,
      titles,
      sanctions,
      applications,
      pushDevices,
      twitch,
      shared,
      polls,
      pollVotes,
    ])
      fail(result.error);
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
      followedStreamers: await followedStreamers(db, follows.data ?? []),
      // Weekly times are in the time zone saved on your profile.
      streamSchedule: { weekly: streamSlots.data ?? [], oneOffAndSkipped: streamEvents.data ?? [] },
      forumThreadVotes: threadVotes.data ?? [],
      forumReplyVotes: replyVotes.data ?? [],
      blogPostLikes: postLikes.data ?? [],
      // Frames you have ("own": your streamer frame, "gift": given to you) and frames you gave.
      avatarFrames: (frames.data ?? []).map((row) => ({
        kind: row.kind,
        effects: row.effects,
        effectChoice: row.effect_choice,
        effectColour: row.effect_color,
        from: row.from_username,
        received_at: row.received_at,
        worn: row.grant_id === profile.data?.worn_frame_id,
      })),
      framesGiven: (frameGifts.data ?? []).map((row) => ({
        to: row.username,
        given_at: row.given_at,
      })),
      // Titles earned for forum and blog posts; shown_title_id in profile is the one you show.
      titles: titles.data ?? [],
      moderationActions: sanctions.data ?? [],
      streamerApplications: applications.data ?? [],
      // Devices with live notifications on. Their push addresses and keys are left out on purpose.
      notificationDevices: pushDevices.data ?? [],
      // The Twitch channel you connected. Twitch ids and webhook ids are left out.
      twitchConnection: twitch.data,
      sharedClipsAndVideos: shared.data ?? [],
      pollsCreated: polls.data ?? [],
      // Only you can see this, also for anonymous polls.
      pollVotes: pollVotes.data ?? [],
      privateMessages: await privateMessages(db, id),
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
    // Stop Twitch sending us updates about this channel (best effort).
    await releaseTwitch(context.userId);
    const { error } = await context.supabase.rpc("delete_my_account");
    fail(error);
    return { deleted: true };
  });

export type MyPlan = {
  features: PremiumFeature[];
  /** The active premium period that ends last, if any; endsAt is null when it was given for good. */
  period: { term: PremiumTerm; startsAt: string; endsAt: string | null; source: string } | null;
};

/** What the signed-in member may use. The database decides; see drizzle/migrations/0006_premium_entitlements.sql. */
export const getMyPlan = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyPlan> => {
    const now = new Date().toISOString();
    const [features, periods] = await Promise.all([
      context.supabase.rpc("my_entitlements"),
      context.supabase
        .from("premium_periods")
        .select("term_months,starts_at,ends_at,source")
        .eq("user_id", context.userId)
        .lte("starts_at", now)
        .gt("ends_at", now)
        .order("ends_at", { ascending: false })
        .limit(1),
    ]);
    fail(features.error);
    fail(periods.error);
    const active = periods.data?.[0];
    return {
      features: (features.data ?? []).filter(isPremiumFeature),
      period: active
        ? {
            term: active.term_months as PremiumTerm,
            startsAt: active.starts_at,
            endsAt: periodEnd(active.ends_at),
            source: active.source,
          }
        : null,
    };
  });

export const getStudioData = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const [posts, categories] = await Promise.all([
      context.supabase
        .from("posts")
        .select(postFields)
        .eq("author_id", context.userId)
        .order("created_at", { ascending: false }),
      context.supabase.from("categories").select("*").eq("kind", "blog").order("position"),
    ]);
    fail(posts.error);
    fail(categories.error);
    return {
      posts: (posts.data ?? []) as unknown as Post[],
      categories: (categories.data ?? []) as Category[],
    };
  });

export const updateMyProfile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(profileSchema)
  .handler(async ({ data, context }) => {
    const { data: profile, error } = await context.supabase
      .from("profiles")
      .update({
        username: data.username,
        display_name: data.displayName,
        bio: data.bio,
        avatar_url: data.avatarUrl || null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", context.userId)
      .select(profileFields)
      .single();
    fail(error);
    return required(profile) as Profile;
  });

export const saveMyStreamLinks = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(streamLinksInput)
  .handler(async ({ data, context }) => {
    // One step in the database: the whole list is saved or nothing changes, and a
    // live stream on a removed channel ends.
    const { error } = await context.supabase.rpc("save_my_stream_links", {
      _links: data.urls.map((url) => ({ url, platform: detectPlatform(url) })),
    });
    fail(error);
    return { success: true };
  });

export const setMyLiveStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(liveStatusInput)
  .handler(async ({ data, context }) => {
    if (!data.linkId) {
      const { error } = await context.supabase
        .from("profiles")
        .update({ is_live: false, updated_at: new Date().toISOString() })
        .eq("id", context.userId);
      fail(error);
      return { live: false, url: null };
    }
    await requireStreamer(
      context.supabase,
      context.userId,
      "Ask an administrator for the streamer role to go live",
    );
    const { data: link, error: linkError } = await context.supabase
      .from("stream_links")
      .select("url")
      .eq("id", data.linkId)
      .eq("profile_id", context.userId)
      .single();
    fail(linkError);
    const url = required(link, "Choose one of your own channels").url;
    const { data: before, error: beforeError } = await context.supabase
      .from("profiles")
      .select("is_live")
      .eq("id", context.userId)
      .single();
    fail(beforeError);
    const { error } = await context.supabase
      .from("profiles")
      .update({ is_live: true, stream_url: url, updated_at: new Date().toISOString() })
      .eq("id", context.userId);
    fail(error);
    // Only going live (not switching channel while live) notifies followers.
    if (!before?.is_live) {
      const request = getRequest() as NitroRequest;
      const work = notifyLiveFollowers(context.supabase, context.userId, url, request);
      // Let the Worker finish sending after the response, so Go live stays instant.
      if (request.waitUntil) request.waitUntil(work);
      else await work;
    }
    return { live: true, url };
  });

export const myPlanQuery = () =>
  queryOptions({ queryKey: ["my-plan"], queryFn: () => getMyPlan() });

export const studioQuery = () =>
  queryOptions({ queryKey: ["studio"], queryFn: () => getStudioData() });
