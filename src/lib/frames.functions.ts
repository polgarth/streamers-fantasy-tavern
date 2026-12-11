// Server functions for avatar frames. Rules live in the database
// (drizzle/migrations/0013_avatar_frames.sql); these functions only call it and
// turn its answers into messages for members.
import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  effectColourPattern,
  flagHeight,
  frameBucket,
  frameEffects,
  type AdminFrame,
  type FrameGiving,
  type FramePicture,
  type MyFrame,
} from "@/lib/frames";
import { requireAdmin } from "@/lib/community-db";
import type { PremiumTerm } from "@/lib/premium";
import { imageMimeTypes, readImageInfo } from "@/lib/image-check";

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

const pictureFields = "full_path,simple_path,spark_color,hole,flag_path,effect";
const maxFrameBytes = 1024 * 1024;

type Db = SupabaseClient<Database>;

// Members ---------------------------------------------------------------------

export const getMyFrames = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ frames: MyFrame[]; wornId: string | null }> => {
    const db = context.supabase;
    const [frames, profile] = await Promise.all([
      db.rpc("my_frames"),
      db.from("profiles").select("worn_frame_id").eq("id", context.userId).single(),
    ]);
    fail(frames.error);
    fail(profile.error);
    return {
      wornId: profile.data?.worn_frame_id ?? null,
      frames: (frames.data ?? []).map((row) => ({
        grantId: row.grant_id,
        kind: row.kind === "own" ? "own" : "gift",
        effects: row.effects,
        effectChoice: frameEffects.find((name) => name === row.effect_choice) ?? null,
        effectColor: row.effect_color,
        legendary: row.legendary,
        picture: {
          full_path: row.full_path,
          simple_path: row.simple_path,
          spark_color: row.spark_color,
          hole: row.hole,
          flag_path: row.flag_path,
          effect: row.effect,
        },
        from: row.from_username
          ? {
              username: row.from_username,
              display_name: row.from_display_name ?? row.from_username,
            }
          : null,
        receivedAt: row.received_at,
        seen: row.seen,
      })),
    };
  });

/** Administrators put on any frame themselves (full version with sparkles), no streamer needed. */
export const adminWearFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ frameId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { data: grantId, error } = await context.supabase.rpc("admin_wear_frame", {
      _frame_id: data.frameId,
    });
    fail(error);
    return { wornId: grantId };
  });

/** The effect on one of your frames (null = the frame's own). The database checks it's yours and comes with effects. */
export const setMyFrameEffect = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ grantId: z.string().uuid(), effect: z.enum(frameEffects).nullable() }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("set_my_frame_effect", {
      _grant_id: data.grantId,
      _effect: data.effect,
    });
    fail(error);
    return { effect: data.effect };
  });

export const setMyFrameEffectColour = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      grantId: z.string().uuid(),
      colour: z.string().toLowerCase().regex(effectColourPattern).nullable(),
    }),
  )
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("set_my_frame_effect_color", {
      _grant_id: data.grantId,
      _color: data.colour,
    });
    fail(error);
    return { colour: data.colour };
  });

export const wearFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ grantId: z.string().uuid().nullable() }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ worn_frame_id: data.grantId })
      .eq("id", context.userId);
    fail(error);
    return { wornId: data.grantId };
  });

// Streamers -------------------------------------------------------------------

export const getMyFrameGiving = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<FrameGiving> => {
    const db = context.supabase;
    // A plan with sparkles turns them on for frames already given.
    const sync = await db.rpc("sync_my_frame_effects");
    fail(sync.error);
    const [owned, limit, gifts, features, admin] = await Promise.all([
      db
        .from("frame_owners")
        .select(`frame_id,frame:avatar_frames(${pictureFields})`)
        .eq("streamer_id", context.userId)
        .order("created_at"),
      db.rpc("frame_gift_limit", { _streamer: context.userId }),
      db.rpc("my_frame_gifts"),
      db.rpc("my_entitlements"),
      db.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
    ]);
    fail(owned.error);
    fail(limit.error);
    fail(gifts.error);
    fail(features.error);
    const counts = limit.data?.[0] ?? { followers: 0, gift_limit: 1, given: 0 };
    return {
      frames: (owned.data ?? []).flatMap((row) =>
        row.frame ? [{ id: row.frame_id, picture: row.frame as FramePicture }] : [],
      ),
      sparkles: (features.data ?? []).includes("frame_effects"),
      moreGifts: (features.data ?? []).includes("more_frame_gifts"),
      unlimited: Boolean(admin.data),
      followers: counts.followers,
      limit: counts.gift_limit,
      given: counts.given,
      gifts: (gifts.data ?? []).map((row) => ({
        grantId: row.grant_id,
        frameId: row.frame_id,
        username: row.username,
        display_name: row.display_name,
        avatar_url: row.avatar_url,
        given_at: row.given_at,
      })),
    };
  });

async function memberId(db: Db, username: string) {
  const { data, error } = await db
    .from("profiles")
    .select("id")
    .eq("username", username.trim().replace(/^@/, ""))
    .maybeSingle();
  fail(error);
  if (!data) throw new Error("No member with that username");
  return data.id;
}

function grantError(error: { code?: string; message: string } | null) {
  if (error?.code === "23505") throw new Error("This member already has this frame");
  if (error && /row-level security/i.test(error.message))
    throw new Error("You can't give this frame");
  fail(error);
}

/** Free for every streamer with a frame; the database checks the follower and the limit. */
export const giveFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ frameId: z.string().uuid(), username: z.string().trim().min(1).max(40) }),
  )
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const userId = await memberId(db, data.username);
    const { error } = await db.from("frame_grants").insert({
      frame_id: data.frameId,
      user_id: userId,
      granted_by: context.userId,
      kind: "gift",
    });
    grantError(error);
    return { given: true };
  });

export const takeBackFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ grantId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { data: rows, error } = await context.supabase
      .from("frame_grants")
      .delete()
      .eq("id", data.grantId)
      .eq("granted_by", context.userId)
      .eq("kind", "gift")
      .select("id");
    fail(error);
    if (!rows?.length) throw new Error("This frame was already taken back");
    return { takenBack: true };
  });

// Administrators --------------------------------------------------------------

// PostgREST returns at most 1000 rows per request, and a long id list doesn't
// fit in one URL, so admin lists are read in pages and looked up in batches.
const pageSize = 1000;
const idBatch = 150;

async function allRows<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
) {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await page(from, from + pageSize - 1);
    fail(error);
    rows.push(...(data ?? []));
    if (!data || data.length < pageSize) return rows;
  }
}

async function profilesById(db: Db, ids: Iterable<string>) {
  const list = [...ids];
  const batches = [];
  for (let index = 0; index < list.length; index += idBatch)
    batches.push(list.slice(index, index + idBatch));
  const results = await Promise.all(
    batches.map((batch) => db.from("profiles").select("id,username,display_name").in("id", batch)),
  );
  const byId = new Map<string, { id: string; username: string; display_name: string }>();
  for (const result of results) {
    fail(result.error);
    for (const person of result.data ?? []) byId.set(person.id, person);
  }
  return byId;
}

export const getAdminFrames = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminFrame[]> => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const [frames, ownerRows, grantRows, wornRows] = await Promise.all([
      allRows((from, to) =>
        db
          .from("avatar_frames")
          .select(`id,name,${pictureFields}`)
          .order("created_at")
          .order("id")
          .range(from, to),
      ),
      allRows((from, to) =>
        db
          .from("frame_owners")
          .select("frame_id,streamer_id")
          .order("frame_id")
          .order("streamer_id")
          .range(from, to),
      ),
      allRows((from, to) =>
        db
          .from("frame_grants")
          .select("id,frame_id,user_id,granted_by,kind,effects,tier")
          .order("created_at")
          .order("id")
          .range(from, to),
      ),
      allRows((from, to) =>
        db
          .from("profiles")
          .select("id,worn_frame_id")
          .not("worn_frame_id", "is", null)
          .order("id")
          .range(from, to),
      ),
    ]);
    const ids = new Set<string>();
    for (const row of ownerRows) ids.add(row.streamer_id);
    for (const row of grantRows) {
      ids.add(row.user_id);
      if (row.granted_by) ids.add(row.granted_by);
    }
    const byId = await profilesById(db, ids);
    const wornIds = new Set(wornRows.map((row) => row.worn_frame_id));
    return frames.map((frame) => ({
      ...frame,
      owners: ownerRows
        .filter((row) => row.frame_id === frame.id)
        .flatMap((row) => {
          const person = byId.get(row.streamer_id);
          return person
            ? [
                {
                  streamerId: person.id,
                  username: person.username,
                  display_name: person.display_name,
                },
              ]
            : [];
        }),
      holders: grantRows
        .filter((row) => row.frame_id === frame.id)
        .flatMap((row) => {
          const person = byId.get(row.user_id);
          return person
            ? [
                {
                  grantId: row.id,
                  username: person.username,
                  display_name: person.display_name,
                  kind: row.kind === "own" ? ("own" as const) : ("gift" as const),
                  effects: row.effects,
                  tier: (row.tier ?? null) as PremiumTerm | null,
                  from: row.granted_by ? (byId.get(row.granted_by)?.username ?? null) : null,
                  worn: wornIds.has(row.id),
                },
              ]
            : [];
        }),
    }));
  });

/** Administrators give any frame to any member: no limit, no tag needed. */
export const adminGiveFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      frameId: z.string().uuid(),
      username: z.string().trim().min(1).max(40),
      version: z.enum(["full", "simple"]),
      // The plan tier this frame comes from: 3 months adds rare effects, yearly also legendary ones.
      tier: z.union([z.literal(1), z.literal(3), z.literal(12)]),
    }),
  )
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const userId = await memberId(db, data.username);
    const { error } = await db.from("frame_grants").insert({
      frame_id: data.frameId,
      user_id: userId,
      granted_by: context.userId,
      kind: data.version === "full" ? "own" : "gift",
      effects: data.tier >= 3,
      tier: data.tier,
    });
    grantError(error);
    return { given: true };
  });

export const adminTakeBackFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ grantId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const { error } = await db.from("frame_grants").delete().eq("id", data.grantId);
    fail(error);
    return { takenBack: true };
  });

const pictureInput = z.object({
  base64: z.string().max(Math.ceil((maxFrameBytes * 4) / 3) + 8),
  hole: z.number().min(0.2).max(0.5),
});

async function uploadPicture(
  db: Db,
  frameId: string,
  version: "full" | "simple" | "flag",
  base64: string,
) {
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  } catch {
    throw new Error("The picture couldn't be read");
  }
  if (bytes.length > maxFrameBytes) throw new Error("A frame picture must be 1 MB or smaller");
  const info = readImageInfo(bytes);
  if (!info || info.format === "jpeg")
    throw new Error("Use a PNG or WebP picture with a transparent middle");
  if (version === "flag") {
    if (info.height !== flagHeight || info.width < flagHeight * 2.5 || info.width > flagHeight * 8)
      throw new Error(`A flag must be ${flagHeight} pixels high and 2.5–8 times as wide`);
  } else if (info.width !== info.height || info.width < 256 || info.width > 1024)
    throw new Error("A frame picture must be square, 256–1024 pixels");
  const path = `${frameId}/${version}-${Date.now()}.${info.format}`;
  const { error } = await db.storage.from(frameBucket).upload(path, bytes, {
    contentType: imageMimeTypes[info.format],
    cacheControl: "31536000",
    upsert: false,
  });
  fail(error);
  return path;
}

export const saveFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      id: z.string().uuid().optional(),
      name: z.string().trim().min(1).max(40),
      sparkColor: z.string().regex(/^#[0-9a-f]{6}$/),
      effect: z.enum(frameEffects),
      full: pictureInput.optional(),
      simple: pictureInput.optional(),
      flag: z.object({ base64: z.string().max(Math.ceil((maxFrameBytes * 4) / 3) + 8) }).optional(),
      removeFlag: z.boolean().optional(),
    }),
  )
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const id = data.id ?? crypto.randomUUID();
    let current: {
      full_path: string;
      simple_path: string;
      hole: number;
      flag_path: string | null;
    } | null = null;
    if (data.id) {
      const { data: row, error } = await db
        .from("avatar_frames")
        .select("full_path,simple_path,hole,flag_path")
        .eq("id", data.id)
        .single();
      fail(error);
      current = row;
    } else if (!data.full) throw new Error("Add the full frame picture");
    const fullPath = data.full
      ? await uploadPicture(db, id, "full", data.full.base64)
      : current!.full_path;
    // Until a simpler version is uploaded, viewers wear the full picture.
    const simplePath = data.simple
      ? await uploadPicture(db, id, "simple", data.simple.base64)
      : current && current.simple_path !== current.full_path
        ? current.simple_path
        : fullPath;
    const hole = data.full?.hole ?? current!.hole;
    const flagPath = data.flag
      ? await uploadPicture(db, id, "flag", data.flag.base64)
      : data.removeFlag
        ? null
        : (current?.flag_path ?? null);
    const row = {
      name: data.name,
      spark_color: data.sparkColor,
      effect: data.effect,
      full_path: fullPath,
      simple_path: simplePath,
      hole,
      flag_path: flagPath,
    };
    const { error } = data.id
      ? await db.from("avatar_frames").update(row).eq("id", id)
      : await db.from("avatar_frames").insert({ id, ...row });
    if (error?.code === "23505") throw new Error("Another frame already has this name");
    fail(error);
    // Old pictures of this frame that are no longer used.
    if (current) {
      const stale = [current.full_path, current.simple_path, current.flag_path].filter(
        (path): path is string =>
          !!path &&
          !path.startsWith("/") &&
          path !== row.full_path &&
          path !== row.simple_path &&
          path !== row.flag_path,
      );
      if (stale.length) await db.storage.from(frameBucket).remove(stale);
    }
    return { id };
  });

export const deleteFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ id: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const { data: rows, error } = await db
      .from("avatar_frames")
      .delete()
      .eq("id", data.id)
      .select("full_path,simple_path,flag_path");
    fail(error);
    const files = (rows ?? [])
      .flatMap((row) => [row.full_path, row.simple_path, row.flag_path])
      .filter((path): path is string => !!path && !path.startsWith("/"));
    if (files.length) await db.storage.from(frameBucket).remove([...new Set(files)]);
    return { deleted: true };
  });

export const assignFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ frameId: z.string().uuid(), username: z.string().trim().min(1).max(40) }),
  )
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const { data: person, error: personError } = await db
      .from("profiles")
      .select("id,role")
      .eq("username", data.username.replace(/^@/, ""))
      .maybeSingle();
    fail(personError);
    if (!person) throw new Error("No member with that username");
    if (person.role !== "streamer" && person.role !== "creator" && person.role !== "admin")
      throw new Error("Frames can only be assigned to streamers");
    const { error } = await db
      .from("frame_owners")
      .insert({ frame_id: data.frameId, streamer_id: person.id });
    if (error?.code === "23505") throw new Error("This streamer already has this frame");
    fail(error);
    return { assigned: true };
  });

export const unassignFrame = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ frameId: z.string().uuid(), streamerId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    await requireAdmin(db, context.userId);
    const { error } = await db
      .from("frame_owners")
      .delete()
      .eq("frame_id", data.frameId)
      .eq("streamer_id", data.streamerId);
    fail(error);
    return { unassigned: true };
  });

// Titles and new items ---------------------------------------------------------

export type MyTitle = {
  id: string;
  name: string;
  kind: "forum" | "blog";
  threshold: number;
  obtainedAt: string | null;
  seen: boolean;
};
// canShowAny: administrators may show any title, earned or not (the database allows it too).
export type MyTitles = {
  titles: MyTitle[];
  shownId: string | null;
  forumPosts: number;
  blogPosts: number;
  canShowAny: boolean;
};

/** Every title, which ones the member has, and how far they are. Also awards titles reached since the last visit. */
export const getMyTitles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<MyTitles> => {
    const db = context.supabase;
    const progress = await db.rpc("my_titles");
    fail(progress.error);
    const [titles, mine, profile, admin] = await Promise.all([
      db.from("titles").select("id,name,kind,threshold").order("kind").order("threshold"),
      db.from("member_titles").select("title_id,obtained_at,seen_at").eq("user_id", context.userId),
      db.from("profiles").select("shown_title_id").eq("id", context.userId).single(),
      db.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
    ]);
    fail(titles.error);
    fail(mine.error);
    fail(profile.error);
    fail(admin.error);
    const owned = new Map((mine.data ?? []).map((row) => [row.title_id, row]));
    const counts = progress.data?.[0] ?? { forum_posts: 0, blog_posts: 0 };
    return {
      shownId: profile.data?.shown_title_id ?? null,
      forumPosts: counts.forum_posts,
      blogPosts: counts.blog_posts,
      canShowAny: admin.data === true,
      titles: (titles.data ?? []).map((title) => {
        const row = owned.get(title.id);
        return {
          id: title.id,
          name: title.name,
          kind: title.kind === "blog" ? "blog" : "forum",
          threshold: title.threshold,
          obtainedAt: row?.obtained_at ?? null,
          seen: !row || row.seen_at !== null,
        };
      }),
    };
  });

export const showTitle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ titleId: z.string().max(40).nullable() }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase
      .from("profiles")
      .update({ shown_title_id: data.titleId })
      .eq("id", context.userId);
    fail(error);
    return { shownId: data.titleId };
  });

/** Show or hide the gold Legend badge (yearly plan; administrators turn it on in the Wardrobe). */
export const setShowLegend = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ show: z.boolean() }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("set_show_legend", { _show: data.show });
    fail(error);
    return { show: data.show };
  });

export type NewItems = { titles: number; frames: number; total: number };

export const getMyNewItems = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<NewItems> => {
    const { data, error } = await context.supabase.rpc("my_new_items");
    fail(error);
    const counts = data?.[0] ?? { titles: 0, frames: 0 };
    return { ...counts, total: counts.titles + counts.frames };
  });

/** Called when the member opens the list of their frames or titles. */
export const markItemsSeen = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ kind: z.enum(["titles", "frames"]) }))
  .handler(async ({ context, data }) => {
    const { error } = await context.supabase.rpc("mark_my_items_seen", { _kind: data.kind });
    fail(error);
    return { seen: true };
  });

export const myTitlesQuery = () =>
  queryOptions({ queryKey: ["my-titles"], queryFn: () => getMyTitles() });
export const myNewItemsQuery = () =>
  queryOptions({
    queryKey: ["my-new-items"],
    queryFn: () => getMyNewItems(),
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
export const myFramesQuery = () =>
  queryOptions({ queryKey: ["my-frames"], queryFn: () => getMyFrames() });
export const myFrameGivingQuery = () =>
  queryOptions({ queryKey: ["my-frames", "giving"], queryFn: () => getMyFrameGiving() });
export const adminFramesQuery = () =>
  queryOptions({ queryKey: ["admin-frames"], queryFn: () => getAdminFrames() });
