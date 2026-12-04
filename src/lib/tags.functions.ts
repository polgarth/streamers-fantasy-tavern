import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { AppRole } from "@/lib/permissions";
import { tagLogoBucket, tagNameInput, type FollowedTag, type MyTags } from "@/lib/tags";
import { imageMimeTypes, readImageInfo, tagLogoProblem, tagLogoRules } from "@/lib/image-check";
import { client, fail, loadCensor, type AuthedClient } from "@/lib/community-db";

export async function removeTagLogoFiles(db: AuthedClient, userId: string, keep?: string) {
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

export const myTagsQuery = () => queryOptions({ queryKey: ["my-tags"], queryFn: () => getMyTags() });

export const myTagFollowersQuery = () => queryOptions({ queryKey: ["my-tags", "followers"], queryFn: () => getMyTagFollowers() });
