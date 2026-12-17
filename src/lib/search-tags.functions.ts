import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { client, fail, loadCensor, requireStreamer } from "@/lib/community-db";
import type { Censor } from "@/lib/censor";
import { countTags, maxSearchTags, searchTagPattern, uniqueTags } from "@/lib/search-tags";

/** Tags in use by streamers and creators, most used first, without banned words. */
export async function loadTagCounts(db: ReturnType<typeof client>, censor: Censor) {
  const { data, error } = await db
    .from("profiles")
    .select("search_tags")
    .in("role", ["streamer", "creator", "admin"])
    .not("search_tags", "eq", "{}")
    .limit(500);
  fail(error);
  return countTags(data ?? []).filter((tag) => censor(tag.label) === tag.label);
}

const getTagCounts = createServerFn({ method: "GET" }).handler(async () => {
  const db = client();
  return loadTagCounts(db, await loadCensor(db));
});

export const tagCountsQuery = () =>
  queryOptions({ queryKey: ["search-tags"], queryFn: () => getTagCounts() });

export const saveMySearchTags = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ tags: z.array(z.string().max(60)).max(20) }))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    await requireStreamer(
      db,
      context.userId,
      "Only streamers and content creators can add search tags",
    );
    const tags = uniqueTags(data.tags);
    if (tags.length > maxSearchTags) throw new Error(`You can add up to ${maxSearchTags} tags`);
    const censor = await loadCensor(db);
    for (const tag of tags) {
      if (!searchTagPattern.test(tag))
        throw new Error("Tags are 2 to 30 letters, numbers or spaces");
      if (censor(tag) !== tag) throw new Error("One of these tags isn't allowed");
    }
    const { error } = await db
      .from("profiles")
      .update({ search_tags: tags })
      .eq("id", context.userId);
    fail(error);
    return { tags };
  });
