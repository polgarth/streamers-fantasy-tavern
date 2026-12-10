import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Heart, Minus, Plus } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import {
  myPostLikeQuery,
  myThreadVotesQuery,
  setPostLike,
  voteOnReply,
  voteOnThread,
} from "@/lib/votes.functions";
import { errorMessage, formatScore } from "@/lib/format";
import { cn } from "@/lib/utils";

type Vote = -1 | 0 | 1;

function signInSearch() {
  return {
    mode: "signin" as const,
    redirect: typeof window === "undefined" ? undefined : window.location.pathname,
  };
}

const pill = "inline-flex items-center rounded-full border bg-background/40 text-xs";
const iconButton =
  "grid size-7 place-items-center rounded-full text-muted-foreground transition hover:bg-primary/10 hover:text-primary disabled:pointer-events-none disabled:opacity-40";

function ScoreControl({
  score,
  vote,
  onVote,
  disabled,
  disabledReason,
  label,
}: {
  score: number;
  vote: Vote;
  onVote: (value: Vote) => void;
  disabled: boolean;
  disabledReason?: string | undefined;
  label: string;
}) {
  const { user, loading } = useAuth();
  const scoreText = (
    <span
      className={cn(
        "min-w-7 px-1 text-center font-bold tabular-nums",
        score > 0 && "text-primary",
        score < 0 && "text-destructive",
      )}
      aria-label={`Score ${formatScore(score)}`}
    >
      {formatScore(score)}
    </span>
  );
  if (!loading && !user) {
    return (
      <span className={pill} title="Sign in to vote">
        <Link
          to="/auth"
          search={signInSearch()}
          className={iconButton}
          aria-label={`Sign in to vote + on this ${label}`}
        >
          <Plus className="size-3.5" />
        </Link>
        {scoreText}
        <Link
          to="/auth"
          search={signInSearch()}
          className={iconButton}
          aria-label={`Sign in to vote − on this ${label}`}
        >
          <Minus className="size-3.5" />
        </Link>
      </span>
    );
  }
  return (
    <span className={pill} role="group" aria-label={`Vote on this ${label}`} title={disabledReason}>
      <button
        type="button"
        className={cn(iconButton, vote === 1 && "bg-primary/15 text-primary")}
        aria-pressed={vote === 1}
        aria-label={vote === 1 ? "Remove your + vote" : `Vote + on this ${label}`}
        disabled={disabled}
        onClick={() => onVote(vote === 1 ? 0 : 1)}
      >
        <Plus className="size-3.5" />
      </button>
      {scoreText}
      <button
        type="button"
        className={cn(iconButton, vote === -1 && "bg-destructive/15 text-destructive")}
        aria-pressed={vote === -1}
        aria-label={vote === -1 ? "Remove your − vote" : `Vote − on this ${label}`}
        disabled={disabled}
        onClick={() => onVote(vote === -1 ? 0 : -1)}
      >
        <Minus className="size-3.5" />
      </button>
    </span>
  );
}

/** Shared by thread and reply votes: optimistic score, then the server's total. */
function useVote(
  serverScore: number,
  serverVote: Vote,
  send: (value: Vote) => Promise<{ score: number }>,
  threadId: string,
) {
  const queryClient = useQueryClient();
  const [local, setLocal] = useState<{ score: number; vote: Vote } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setLocal(null);
  }, [serverScore, serverVote]);
  const current = local ?? { score: serverScore, vote: serverVote };
  async function cast(value: Vote) {
    const previous = current;
    setLocal({ score: previous.score - previous.vote + value, vote: value });
    setBusy(true);
    try {
      const result = await send(value);
      setLocal({ score: result.score, vote: value });
      void queryClient.invalidateQueries({ queryKey: ["my-votes", threadId] });
    } catch (error) {
      setLocal(previous);
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return { ...current, busy, cast };
}

export function ThreadVotes({
  threadId,
  authorId,
  score,
  closed = false,
}: {
  threadId: string;
  authorId: string | null;
  score: number;
  closed?: boolean;
}) {
  const { user } = useAuth();
  const { data } = useQuery({ ...myThreadVotesQuery(threadId), enabled: Boolean(user) });
  const own = Boolean(user && user.id === authorId);
  const state = useVote(
    score,
    data?.thread ?? 0,
    (value) => voteOnThread({ data: { threadId, value } }),
    threadId,
  );
  return (
    <ScoreControl
      score={state.score}
      vote={state.vote}
      onVote={(value) => void state.cast(value)}
      disabled={state.busy || own || closed || (Boolean(user) && !data)}
      disabledReason={
        closed
          ? "This discussion is archived"
          : own
            ? "You can't vote on your own discussion"
            : undefined
      }
      label="discussion"
    />
  );
}

export function ReplyVotes({
  threadId,
  replyId,
  authorId,
  score,
  closed = false,
}: {
  threadId: string;
  replyId: string;
  authorId: string;
  score: number;
  closed?: boolean;
}) {
  const { user } = useAuth();
  const { data } = useQuery({ ...myThreadVotesQuery(threadId), enabled: Boolean(user) });
  const own = Boolean(user && user.id === authorId);
  const state = useVote(
    score,
    data?.replies[replyId] ?? 0,
    (value) => voteOnReply({ data: { replyId, value } }),
    threadId,
  );
  return (
    <ScoreControl
      score={state.score}
      vote={state.vote}
      onVote={(value) => void state.cast(value)}
      disabled={state.busy || own || closed || (Boolean(user) && !data)}
      disabledReason={
        closed
          ? "This discussion is archived"
          : own
            ? "You can't vote on your own reply"
            : undefined
      }
      label="reply"
    />
  );
}

/** Blog post heart with the number of likes. */
export function LikeButton({
  postId,
  authorId,
  likes,
}: {
  postId: string;
  authorId: string | null;
  likes: number;
}) {
  const { user, loading } = useAuth();
  const { data } = useQuery({ ...myPostLikeQuery(postId), enabled: Boolean(user) });
  const [local, setLocal] = useState<{ liked: boolean; likes: number } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setLocal(null);
  }, [likes, data?.liked]);
  const current = local ?? { liked: data?.liked ?? false, likes };
  const own = Boolean(user && user.id === authorId);
  const label = `${current.likes} ${current.likes === 1 ? "like" : "likes"}`;
  const body = (
    <>
      <Heart className={cn("size-4 transition", current.liked && "fill-current")} />
      <span className="font-bold tabular-nums">{current.likes}</span>
    </>
  );
  const className = cn(
    "inline-flex h-9 items-center gap-2 rounded-full border px-4 text-sm transition",
    current.liked
      ? "border-rose-400/50 bg-rose-500/10 text-rose-400"
      : "text-muted-foreground hover:border-rose-400/50 hover:text-rose-400",
  );

  if (!loading && !user)
    return (
      <Link
        to="/auth"
        search={signInSearch()}
        className={className}
        aria-label={`${label}. Sign in to like this story`}
        title="Sign in to like this story"
      >
        {body}
      </Link>
    );

  async function toggle() {
    const previous = current;
    const liked = !previous.liked;
    setLocal({ liked, likes: previous.likes + (liked ? 1 : -1) });
    setBusy(true);
    try {
      const result = await setPostLike({ data: { postId, liked } });
      setLocal({ liked: result.liked, likes: result.likes });
    } catch (error) {
      setLocal(previous);
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      className={cn(className, "disabled:cursor-not-allowed disabled:opacity-60")}
      aria-pressed={current.liked}
      aria-label={
        own ? label : current.liked ? `Unlike this story (${label})` : `Like this story (${label})`
      }
      title={own ? "You can't like your own story" : undefined}
      disabled={busy || own || (Boolean(user) && !data)}
      onClick={() => void toggle()}
    >
      {body}
    </button>
  );
}
