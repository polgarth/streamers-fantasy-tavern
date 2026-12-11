// Server functions for "Share new content". See src/lib/shared-content.ts.
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { client, fail, loadCensor, required } from "@/lib/community-db";
import type { Censor } from "@/lib/censor";
import { notifyNewContent } from "@/lib/push.functions";
import { platformLabels } from "@/lib/streaming";
import {
  contentUrlInput,
  fetchContentPreview,
  shareContentInput,
  type SharedContent,
  type SharedContentWithAuthor,
} from "@/lib/shared-content";
import type { NitroRequest } from "@/lib/visit-tracking";

const contentFields = "id,url,platform,title,note,thumbnail_url,created_at";
const authorFields =
  "author:profiles!shared_content_profile_id_fkey(id,username,display_name,avatar_url)";

/** Title and preview image for the form, before sharing. */
export const previewContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ url: contentUrlInput }))
  .handler(async ({ data }) => fetchContentPreview(data.url));

export const shareContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(shareContentInput)
  .handler(async ({ data, context }) => {
    // The preview image is always fetched here, never taken from the browser.
    const preview = await fetchContentPreview(data.url);
    const title = data.title || preview.title || `New video on ${platformLabels[preview.platform]}`;
    const { data: row, error } = await context.supabase
      .from("shared_content")
      .insert({
        profile_id: context.userId,
        url: data.url,
        platform: preview.platform,
        title,
        note: data.note || null,
        thumbnail_url: preview.thumbnail,
      })
      .select(contentFields)
      .single();
    fail(error);
    const shared = required(row) as SharedContent;
    if (data.notify) {
      const request = getRequest() as NitroRequest;
      const work = notifyNewContent(context.supabase, context.userId, shared, request);
      if (request.waitUntil) request.waitUntil(work);
      else await work;
    }
    return shared;
  });

export const deleteSharedContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("shared_content").delete().eq("id", data.id);
    fail(error);
    return { deleted: true };
  });

function clean(censor: Censor, row: SharedContentWithAuthor): SharedContentWithAuthor {
  return {
    ...row,
    title: censor(row.title),
    note: row.note ? censor(row.note) : null,
    author: row.author ? { ...row.author, display_name: censor(row.author.display_name) } : null,
  };
}

/** The signed-in member's own shared links, newest first. */
export const getMySharedContent = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("shared_content")
      .select(contentFields)
      .eq("profile_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(30);
    fail(error);
    return (data ?? []) as SharedContent[];
  });

export const mySharedContentQuery = () =>
  queryOptions({ queryKey: ["my-shared-content"], queryFn: () => getMySharedContent() });

/** Latest shared links, for the home page (all members) or one profile. */
export const getLatestContent = createServerFn({ method: "GET" })
  .inputValidator(
    z.object({ profileId: z.string().uuid().optional(), limit: z.number().int().min(1).max(12) }),
  )
  .handler(async ({ data }) => {
    const db = client();
    const censor = await loadCensor(db);
    let query = db
      .from("shared_content")
      .select(`${contentFields},${authorFields}`)
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (data.profileId) query = query.eq("profile_id", data.profileId);
    const { data: rows, error } = await query;
    fail(error);
    return ((rows ?? []) as unknown as SharedContentWithAuthor[]).map((row) => clean(censor, row));
  });

export const latestContentQuery = (profileId?: string, limit = 6) =>
  queryOptions({
    queryKey: ["latest-content", profileId ?? "all", limit],
    queryFn: () => getLatestContent({ data: { profileId, limit } }),
  });
