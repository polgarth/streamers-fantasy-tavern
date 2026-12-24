// Server functions for polls. Who may do what is decided by the database
// (drizzle/migrations/0052_polls.sql).
import { createServerFn } from "@tanstack/react-start";
import { queryOptions } from "@tanstack/react-query";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { client, fail, loadCensor, type AuthedClient } from "@/lib/community-db";
import {
  createPollInput,
  pollStatus,
  votePollInput,
  type Poll,
  type PollOption,
  type PollVoter,
} from "@/lib/polls";

const pollFields =
  "id,question,details,multiple,allow_custom,anonymous,official,starts_at,ends_at,options:poll_options(id,label,position,custom),author:profiles!polls_author_id_fkey(id,username,display_name,avatar_url)";

type PollRow = Omit<Poll, "status" | "voters" | "options"> & {
  options: (Omit<PollOption, "votes"> & { position: number })[];
};

/** Adds voter counts and, for ended polls, votes; masks banned words. */
async function withResults(db: AuthedClient, rows: PollRow[]): Promise<Poll[]> {
  if (!rows.length) return [];
  const ids = rows.map((row) => row.id);
  const [counts, results, censor] = await Promise.all([
    db.rpc("poll_voter_counts", { _poll_ids: ids }),
    db.rpc("poll_results", { _poll_ids: ids }),
    loadCensor(db),
  ]);
  fail(counts.error);
  fail(results.error);
  const voters = new Map((counts.data ?? []).map((row) => [row.poll_id, row.voters]));
  const votes = new Map((results.data ?? []).map((row) => [row.option_id, row.votes]));
  return rows.map((row) => ({
    ...row,
    question: censor(row.question),
    details: row.details ? censor(row.details) : null,
    author: { ...row.author, display_name: censor(row.author.display_name) },
    status: pollStatus(row),
    voters: voters.get(row.id) ?? 0,
    options: [...row.options]
      .sort((a, b) => a.position - b.position)
      .map(({ id, label, custom }) => ({
        id,
        label: censor(label),
        custom,
        votes: votes.get(id) ?? null,
      })),
  }));
}

/** Open polls first (ending soonest), then ended ones, newest first. */
const openFirst = (a: Poll, b: Poll) =>
  a.status !== b.status
    ? a.status === "ended"
      ? 1
      : -1
    : a.status === "ended"
      ? Date.parse(b.ends_at) - Date.parse(a.ends_at)
      : Date.parse(a.ends_at) - Date.parse(b.ends_at);

/** Polls anyone can see: everyone's, or one streamer's. */
const getPolls = createServerFn({ method: "GET" })
  .inputValidator(z.object({ authorId: z.string().uuid().optional() }))
  .handler(async ({ data }): Promise<Poll[]> => {
    const db = client();
    let query = db.from("polls").select(pollFields);
    if (data.authorId) query = query.eq("author_id", data.authorId).eq("official", false);
    const { data: rows, error } = await query
      .order("ends_at", { ascending: false })
      .limit(data.authorId ? 10 : 60);
    fail(error);
    return (await withResults(db, (rows ?? []) as unknown as PollRow[])).sort(openFirst);
  });

/** Everything the signed-in author created, planned polls too. */
const getMyPolls = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Poll[]> => {
    const { data: rows, error } = await context.supabase
      .from("polls")
      .select(pollFields)
      .eq("author_id", context.userId)
      .order("ends_at", { ascending: false })
      .limit(50);
    fail(error);
    return (await withResults(context.supabase, (rows ?? []) as unknown as PollRow[])).sort(
      openFirst,
    );
  });

/** The answers the signed-in member chose, by poll. */
const getMyPollVotes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Record<string, string[]>> => {
    const { data, error } = await context.supabase
      .from("poll_votes")
      .select("poll_id,option_id")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false })
      .limit(1000);
    fail(error);
    const byPoll: Record<string, string[]> = {};
    for (const row of data ?? []) (byPoll[row.poll_id] ??= []).push(row.option_id);
    return byPoll;
  });

const getPollVoters = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ pollId: z.string().uuid() }))
  .handler(async ({ data, context }): Promise<PollVoter[]> => {
    const [{ data: rows, error }, censor] = await Promise.all([
      context.supabase.rpc("poll_voters", { _poll_id: data.pollId }),
      loadCensor(context.supabase),
    ]);
    fail(error);
    return (rows ?? []).map((row) => ({ ...row, display_name: censor(row.display_name) }));
  });

export const createPoll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(createPollInput)
  .handler(async ({ data, context }) => {
    const { data: id, error } = await context.supabase.rpc("create_poll", {
      _question: data.question,
      _details: data.details,
      _options: data.options,
      _multiple: data.multiple,
      _allow_custom: data.allowCustom,
      _anonymous: data.anonymous,
      _starts_at: data.startsAt,
      _ends_at: data.endsAt,
    });
    fail(error);
    return { id };
  });

export const votePoll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(votePollInput)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("cast_poll_vote", {
      _poll_id: data.pollId,
      _option_ids: data.optionIds,
      _custom: data.custom.trim() || null,
    });
    fail(error);
    return { voted: true };
  });

export const endPoll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ pollId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("end_poll", { _poll_id: data.pollId });
    fail(error);
    return { ended: true };
  });

export const deletePoll = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ pollId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: rows, error } = await context.supabase
      .from("polls")
      .delete()
      .eq("id", data.pollId)
      .select("id");
    fail(error);
    if (!rows?.length) throw new Error("You can't delete this poll");
    return { deleted: true };
  });

export const removePollAnswer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ optionId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("remove_poll_answer", {
      _option_id: data.optionId,
    });
    fail(error);
    return { removed: true };
  });

// Every key starts with "polls", so one invalidation refreshes them all.
export const pollsQuery = (authorId?: string) =>
  queryOptions({
    queryKey: ["polls", "public", authorId ?? "all"],
    queryFn: () => getPolls({ data: { authorId } }),
  });
export const myPollsQuery = () =>
  queryOptions({ queryKey: ["polls", "mine"], queryFn: () => getMyPolls() });
export const myPollVotesQuery = () =>
  queryOptions({ queryKey: ["polls", "my-votes"], queryFn: () => getMyPollVotes() });
export const pollVotersQuery = (pollId: string) =>
  queryOptions({
    queryKey: ["polls", "voters", pollId],
    queryFn: () => getPollVoters({ data: { pollId } }),
  });
