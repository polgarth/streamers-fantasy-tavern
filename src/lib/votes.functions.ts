import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fail } from "@/lib/community-db";

// Forum votes and blog hearts -----------------------------------------------
// One per member and item, never on your own content (0012_votes_likes.sql).
// Totals are public; members only read their own votes.
export type MyThreadVotes = { thread: -1 | 0 | 1; replies: Record<string, -1 | 1> };

export const getMyThreadVotes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ threadId: z.string().uuid() }))
  .handler(async ({ context, data }): Promise<MyThreadVotes> => {
    const db = context.supabase;
    const [thread, replies] = await Promise.all([
      db
        .from("thread_votes")
        .select("value")
        .eq("thread_id", data.threadId)
        .eq("user_id", context.userId)
        .maybeSingle(),
      db
        .from("reply_votes")
        .select("reply_id,value,reply:replies!inner(thread_id)")
        .eq("user_id", context.userId)
        .eq("reply.thread_id", data.threadId),
    ]);
    fail(thread.error);
    fail(replies.error);
    return {
      thread: (thread.data?.value ?? 0) as -1 | 0 | 1,
      replies: Object.fromEntries(
        (replies.data ?? []).map((row) => [row.reply_id, row.value as -1 | 1]),
      ),
    };
  });

export const getMyPostLike = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ postId: z.string().uuid() }))
  .handler(async ({ context, data }) => {
    const { data: row, error } = await context.supabase
      .from("post_likes")
      .select("post_id")
      .eq("post_id", data.postId)
      .eq("user_id", context.userId)
      .maybeSingle();
    fail(error);
    return { liked: Boolean(row) };
  });

const voteValue = z.union([z.literal(-1), z.literal(0), z.literal(1)]);

export const voteOnThread = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ threadId: z.string().uuid(), value: voteValue }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const { error } =
      data.value === 0
        ? await db
            .from("thread_votes")
            .delete()
            .eq("thread_id", data.threadId)
            .eq("user_id", context.userId)
        : await db
            .from("thread_votes")
            .upsert(
              { thread_id: data.threadId, user_id: context.userId, value: data.value },
              { onConflict: "thread_id,user_id" },
            );
    fail(error);
    const { data: row, error: scoreError } = await db
      .from("threads")
      .select("score:thread_score")
      .eq("id", data.threadId)
      .single();
    fail(scoreError);
    return { value: data.value, score: (row as unknown as { score: number }).score };
  });

export const voteOnReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ replyId: z.string().uuid(), value: voteValue }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const { error } =
      data.value === 0
        ? await db
            .from("reply_votes")
            .delete()
            .eq("reply_id", data.replyId)
            .eq("user_id", context.userId)
        : await db
            .from("reply_votes")
            .upsert(
              { reply_id: data.replyId, user_id: context.userId, value: data.value },
              { onConflict: "reply_id,user_id" },
            );
    fail(error);
    const { data: row, error: scoreError } = await db
      .from("replies")
      .select("score:reply_score")
      .eq("id", data.replyId)
      .single();
    fail(scoreError);
    return { value: data.value, score: (row as unknown as { score: number }).score };
  });

export const setPostLike = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ postId: z.string().uuid(), liked: z.boolean() }))
  .handler(async ({ context, data }) => {
    const db = context.supabase;
    const { error } = data.liked
      ? await db
          .from("post_likes")
          .upsert(
            { post_id: data.postId, user_id: context.userId },
            { onConflict: "post_id,user_id", ignoreDuplicates: true },
          )
      : await db
          .from("post_likes")
          .delete()
          .eq("post_id", data.postId)
          .eq("user_id", context.userId);
    fail(error);
    const { data: row, error: countError } = await db
      .from("posts")
      .select("likes:like_count")
      .eq("id", data.postId)
      .single();
    fail(countError);
    return { liked: data.liked, likes: (row as unknown as { likes: number }).likes };
  });

export const myThreadVotesQuery = (threadId: string) =>
  queryOptions({
    queryKey: ["my-votes", threadId],
    queryFn: () => getMyThreadVotes({ data: { threadId } }),
  });

export const myPostLikeQuery = (postId: string) =>
  queryOptions({
    queryKey: ["my-like", postId],
    queryFn: () => getMyPostLike({ data: { postId } }),
  });
