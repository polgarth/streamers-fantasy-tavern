import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Check,
  Clock,
  EyeOff,
  Flag,
  Gem,
  PenLine,
  Trash2,
  Users,
  Vote,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/components/auth-provider";
import { Avatar } from "@/components/community/Avatar";
import { MemberName } from "@/components/community/MemberName";
import { Button } from "@/components/ui/button";
import { errorMessage, formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { pollLimits, pollPercentages, timeLeft, type Poll } from "@/lib/polls";
import {
  deletePoll,
  endPoll,
  myPollVotesQuery,
  pollVotersQuery,
  removePollAnswer,
  votePoll,
} from "@/lib/polls.functions";
import { cn } from "@/lib/utils";

/** The time, updated every 15 seconds; null until the browser takes over the page. */
function useNow() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

export function PollCard({ poll, manage = false }: { poll: Poll; manage?: boolean }) {
  const { user, role } = useAuth();
  const queryClient = useQueryClient();
  const now = useNow();
  const { data: myVotes } = useQuery({ ...myPollVotesQuery(), enabled: !!user });
  const mine = myVotes?.[poll.id] ?? [];
  const [busy, setBusy] = useState(false);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["polls"] });

  // The poll opened or ended while the page was open: get its new state from the server.
  const due =
    now !== null &&
    ((poll.status === "open" && Date.parse(poll.ends_at) < now) ||
      (poll.status === "planned" && Date.parse(poll.starts_at) < now));
  useEffect(() => {
    if (due) void queryClient.invalidateQueries({ queryKey: ["polls"] });
  }, [due, now, queryClient]);

  async function run(work: () => Promise<unknown>, message: string) {
    setBusy(true);
    try {
      await work();
      await refresh();
      toast.success(message);
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const staff = can(role, "moderate");
  const controls = manage || staff || user?.id === poll.author.id;
  const canRemoveAnswers =
    staff || (user?.id === poll.author.id && poll.status !== "ended" && controls);
  const removeAnswer = canRemoveAnswers
    ? (id: string, label: string) => {
        if (window.confirm(`Remove the answer "${label}" and its votes?`))
          void run(() => removePollAnswer({ data: { optionId: id } }), "Answer removed");
      }
    : undefined;

  return (
    <article
      id={`poll-${poll.id}`}
      className="panel flex min-w-0 scroll-mt-32 flex-col p-5 sm:p-6"
      aria-labelledby={`poll-${poll.id}-question`}
    >
      <div className="flex min-w-0 items-center gap-3">
        {poll.official ? (
          <span className="grid size-9 shrink-0 place-items-center rounded-full border border-crystal/40 bg-crystal/10">
            <Gem className="size-4 text-crystal" />
          </span>
        ) : (
          <Avatar author={poll.author} className="size-9" />
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {poll.official ? (
              "The Crystal Tavern team"
            ) : (
              <MemberName username={poll.author.username}>{poll.author.display_name}</MemberName>
            )}
          </p>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="size-3.5 shrink-0" />
            <PollTime poll={poll} now={now} />
          </p>
        </div>
      </div>
      <h3
        id={`poll-${poll.id}-question`}
        className="mt-4 break-words font-editorial text-lg font-bold leading-6"
      >
        {poll.question}
      </h3>
      {poll.details && (
        <p className="mt-2 whitespace-pre-line break-words text-sm leading-6 text-muted-foreground">
          {poll.details}
        </p>
      )}

      {poll.status === "ended" ? (
        <PollResult poll={poll} mine={mine} signedIn={!!user} onRemove={removeAnswer} />
      ) : (
        <PollBallot
          poll={poll}
          mine={mine}
          signedIn={!!user}
          busy={busy}
          onRemove={removeAnswer}
          onVote={(optionIds, custom) =>
            run(
              () => votePoll({ data: { pollId: poll.id, optionIds, custom } }),
              mine.length ? "Your vote was changed" : "Your vote is in",
            )
          }
        />
      )}

      <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-4 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <Users className="size-3.5" />
          {poll.voters} {poll.voters === 1 ? "voter" : "voters"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          {poll.anonymous ? <EyeOff className="size-3.5" /> : <Vote className="size-3.5" />}
          {poll.anonymous
            ? "Anonymous: nobody sees who voted for what"
            : poll.status === "ended"
              ? "Public votes"
              : "Public votes: members see who voted for what when it ends"}
        </span>
      </div>
      {controls && (
        <div className="mt-4 flex flex-wrap gap-2 border-t pt-4">
          {poll.status === "open" && (
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                if (window.confirm("End this poll now? Everyone will be able to see the result."))
                  void run(() => endPoll({ data: { pollId: poll.id } }), "The poll has ended");
              }}
            >
              <Flag />
              End now
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => {
              if (window.confirm("Delete this poll with all its votes? This can't be undone."))
                void run(() => deletePoll({ data: { pollId: poll.id } }), "Poll deleted");
            }}
          >
            <Trash2 />
            Delete
          </Button>
        </div>
      )}
    </article>
  );
}

function PollTime({ poll, now }: { poll: Poll; now: number | null }) {
  // Local times differ between the server and the browser, so they wait for the browser.
  if (now === null) return <>{poll.status === "ended" ? "Ended" : "Open"}</>;
  if (poll.status === "ended") return <>Ended {formatDateTime(poll.ends_at)}</>;
  if (poll.status === "planned") return <>Starts {formatDateTime(poll.starts_at)}</>;
  return (
    <time dateTime={poll.ends_at} title={formatDateTime(poll.ends_at)}>
      Ends in {timeLeft(poll.ends_at, now)}
    </time>
  );
}

type RemoveAnswer = ((id: string, label: string) => void) | undefined;

function RemoveAnswerButton({
  option,
  onRemove,
}: {
  option: Poll["options"][number];
  onRemove: RemoveAnswer;
}) {
  if (!option.custom || !onRemove) return null;
  return (
    <button
      type="button"
      onClick={() => onRemove(option.id, option.label)}
      aria-label={`Remove the answer ${option.label}`}
      className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
    >
      <X className="size-4" />
    </button>
  );
}

const sameChoice = (a: string[], b: string[]) =>
  a.length === b.length && a.every((id) => b.includes(id));

function PollBallot({
  poll,
  mine,
  signedIn,
  busy,
  onVote,
  onRemove,
}: {
  poll: Poll;
  mine: string[];
  signedIn: boolean;
  busy: boolean;
  onVote: (optionIds: string[], custom: string) => Promise<boolean>;
  onRemove: RemoveAnswer;
}) {
  // null: nothing changed here yet, so the saved vote is shown.
  const [draft, setDraft] = useState<string[] | null>(null);
  const [writing, setWriting] = useState(false);
  const [custom, setCustom] = useState("");
  const planned = poll.status === "planned";
  const known = new Set(poll.options.map((option) => option.id));
  const chosen = (draft ?? mine).filter((id) => known.has(id));
  const own = writing ? custom.trim() : "";
  const locked = !signedIn || planned || busy;
  const type = poll.multiple ? "checkbox" : "radio";

  function toggle(id: string) {
    if (!poll.multiple) {
      setWriting(false);
      setDraft([id]);
    } else setDraft(chosen.includes(id) ? chosen.filter((item) => item !== id) : [...chosen, id]);
  }

  async function submit() {
    if (!(await onVote(chosen, own))) return;
    setDraft(null);
    setWriting(false);
    setCustom("");
  }

  const row =
    "flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-md border px-3 py-2 text-sm transition";
  return (
    <form
      className="mt-4"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <fieldset disabled={locked} className="grid min-w-0 grid-cols-1 gap-2">
        <legend className="mb-2 text-xs text-muted-foreground">
          {poll.multiple ? "Choose one or more answers" : "Choose one answer"}
        </legend>
        {poll.options.map((option) => {
          const checked = chosen.includes(option.id);
          return (
            <div key={option.id} className="flex min-w-0 items-center gap-1">
              <label
                className={cn(
                  row,
                  !locked && "cursor-pointer hover:border-primary/60",
                  checked && "border-primary bg-primary/10",
                )}
              >
                <input
                  type={type}
                  name={`poll-${poll.id}`}
                  className="size-4 shrink-0 accent-primary"
                  checked={checked}
                  onChange={() => toggle(option.id)}
                />
                <span className="min-w-0 flex-1 break-words">{option.label}</span>
                {mine.includes(option.id) && (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
                    <Check className="size-3.5" />
                    Your vote
                  </span>
                )}
              </label>
              <RemoveAnswerButton option={option} onRemove={onRemove} />
            </div>
          );
        })}
        {poll.allow_custom && !planned && (
          <label
            className={cn(
              row,
              "flex-wrap border-dashed",
              !locked && "cursor-pointer hover:border-primary/60",
              writing && "border-primary bg-primary/10",
            )}
          >
            <input
              type={type}
              name={`poll-${poll.id}`}
              className="size-4 shrink-0 accent-primary"
              checked={writing}
              onChange={() => {
                setWriting(poll.multiple ? !writing : true);
                if (!poll.multiple) setDraft([]);
              }}
            />
            <span className="inline-flex items-center gap-1.5">
              <PenLine className="size-3.5 text-muted-foreground" />
              My own answer
            </span>
            {writing && (
              <input
                className="form-field mt-0 w-full"
                aria-label="Your own answer"
                value={custom}
                maxLength={pollLimits.label}
                autoFocus
                onChange={(event) => setCustom(event.target.value)}
                placeholder="Other members will see it and can pick it too"
              />
            )}
          </label>
        )}
      </fieldset>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {planned ? (
          <p className="text-sm text-muted-foreground">Voting hasn't started yet.</p>
        ) : signedIn ? (
          <>
            <Button
              disabled={
                busy ||
                (!chosen.length && !own) ||
                (writing && !own) ||
                (!own && sameChoice(chosen, mine))
              }
            >
              <Vote />
              {busy ? "Saving…" : mine.length ? "Change my vote" : "Vote"}
            </Button>
            {mine.length > 0 && (
              <span className="text-xs text-muted-foreground">
                You've voted. The result shows here when the poll ends.
              </span>
            )}
          </>
        ) : (
          <Button asChild variant="outline">
            <Link to="/auth">Sign in to vote</Link>
          </Button>
        )}
      </div>
    </form>
  );
}

const growMs = 1600;

/** 0 → 1 with a soft landing, once `run` is true. Jumps straight to 1 with reduced motion. */
function useGrowth(run: boolean) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (!run) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(1);
      return;
    }
    let frame = 0;
    let start: number | null = null;
    const step = (now: number) => {
      start ??= now;
      const progress = Math.min((now - start) / growMs, 1);
      setValue(1 - (1 - progress) ** 3);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [run]);
  return value;
}

function PollResult({
  poll,
  mine,
  signedIn,
  onRemove,
}: {
  poll: Poll;
  mine: string[];
  signedIn: boolean;
  onRemove: RemoveAnswer;
}) {
  const [shown, setShown] = useState(false);
  const [showVoters, setShowVoters] = useState(false);
  const growth = useGrowth(shown);
  const { data: voters, isError } = useQuery({
    ...pollVotersQuery(poll.id),
    enabled: showVoters && signedIn && !poll.anonymous,
  });
  if (!shown)
    return (
      <div className="mt-5">
        <Button size="lg" className="w-full font-editorial" onClick={() => setShown(true)}>
          <BarChart3 />
          Check the result
        </Button>
      </div>
    );

  const votes = poll.options.map((option) => option.votes ?? 0);
  const percentages = pollPercentages(votes, poll.voters, poll.multiple);
  const top = Math.max(...votes);
  const done = growth === 1;
  return (
    <div className="mt-5">
      {!poll.voters && (
        <p className="mb-4 text-sm text-muted-foreground">Nobody voted in this poll.</p>
      )}
      <ul className="grid grid-cols-1 gap-4">
        {poll.options.map((option, index) => {
          const percent = percentages[index]!;
          const own = mine.includes(option.id);
          const winner = top > 0 && votes[index] === top;
          const names = voters?.filter((voter) => voter.option_id === option.id) ?? [];
          return (
            <li key={option.id} className="min-w-0">
              <div className="flex min-w-0 items-end justify-between gap-3 text-sm">
                <span className={cn("min-w-0 break-words", winner && done && "font-bold")}>
                  {option.label}
                  {own && (
                    <span className="ml-2 inline-flex items-center gap-1 whitespace-nowrap text-xs font-semibold text-primary">
                      <Check className="size-3.5" />
                      Your vote
                    </span>
                  )}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="font-bold tabular-nums" aria-hidden="true">
                    {Math.round(percent * growth)}%
                  </span>
                  <span className="sr-only">
                    {percent}%, {votes[index]} {votes[index] === 1 ? "vote" : "votes"}
                  </span>
                  <RemoveAnswerButton option={option} onRemove={onRemove} />
                </span>
              </div>
              <div
                className={cn(
                  "mt-1.5 h-3 overflow-hidden rounded-full bg-muted",
                  own && "ring-1 ring-primary ring-offset-2 ring-offset-card",
                )}
              >
                <div
                  className={cn("h-full rounded-full", winner ? "bg-primary" : "bg-crystal/70")}
                  style={{ width: `${percent * growth}%` }}
                />
              </div>
              {showVoters && names.length > 0 && (
                <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  {names.map((voter) => (
                    <MemberName key={voter.username} username={voter.username}>
                      {voter.display_name}
                    </MemberName>
                  ))}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {poll.multiple && poll.voters > 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          Members could choose several answers, so the numbers can add up to more than 100%.
        </p>
      )}
      {!poll.anonymous && poll.voters > 0 && signedIn && (
        <Button
          size="sm"
          variant="ghost"
          className="mt-3 px-2 text-muted-foreground"
          aria-expanded={showVoters}
          onClick={() => setShowVoters(!showVoters)}
        >
          <Users />
          {showVoters ? "Hide who voted" : "See who voted"}
        </Button>
      )}
      {isError && <p className="mt-2 text-xs text-destructive">Couldn't load who voted.</p>}
    </div>
  );
}
