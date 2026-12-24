import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Vote } from "lucide-react";
import { PollCard } from "@/components/community/PollCard";
import { pollToAnnounce, type Poll } from "@/lib/polls";
import { pollsQuery } from "@/lib/polls.functions";

const heading = "flex items-center gap-2 font-editorial text-2xl font-bold";

/** Home page: a slim bar about the newest open poll. */
export function PollBar({ polls }: { polls: Poll[] }) {
  const news = pollToAnnounce(polls);
  if (!news) return null;
  const { poll, more } = news;
  const link =
    "inline-flex min-w-0 items-center gap-2 font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline";
  return (
    <section aria-label="New poll" className="border-b border-primary/30 bg-primary/10">
      <div className="section-shell flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 text-sm">
        <Vote className="hidden size-4 shrink-0 text-primary sm:block" />
        {poll.official ? (
          <a href="#tavern-polls" className={link}>
            <span>A new Tavern poll is open. Have your say!</span>
            <ArrowRight className="size-3.5 shrink-0 text-primary" />
          </a>
        ) : (
          <Link
            to="/members/$username"
            params={{ username: poll.author.username }}
            hash="polls"
            className={link}
          >
            <span className="min-w-0 break-words">
              A new poll by <span className="text-primary">{poll.author.display_name}</span> is open
              on their profile
            </span>
            <ArrowRight className="size-3.5 shrink-0 text-primary" />
          </Link>
        )}
        {more > 0 && (
          <Link
            to="/polls"
            className="text-xs text-muted-foreground underline underline-offset-4 hover:text-primary"
          >
            {more} more open {more === 1 ? "poll" : "polls"}
          </Link>
        )}
      </div>
    </section>
  );
}

const weekMs = 7 * 86_400_000;

/** Home page: the Tavern team's open polls, and for a week the ended ones with their result. */
export function TavernPolls({ polls }: { polls: Poll[] }) {
  const [now] = useState(() => Date.now());
  const shown = polls
    .filter(
      (poll) =>
        poll.official && (poll.status === "open" || Date.parse(poll.ends_at) > now - weekMs),
    )
    .slice(0, 2);
  if (!shown.length) return null;
  return (
    <section id="tavern-polls" aria-labelledby="polls-title" className="scroll-mt-28 border-b">
      <div className="section-shell py-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="polls-title" className={heading}>
            <Vote className="size-5 text-primary" />
            Tavern polls
          </h2>
          <Link
            to="/polls"
            className="inline-flex items-center gap-2 text-xs text-muted-foreground underline underline-offset-4 hover:text-primary"
          >
            All polls <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <PollGrid polls={shown} />
      </div>
    </section>
  );
}

/** A streamer's polls on their public profile. */
export function ProfilePolls({ authorId }: { authorId: string }) {
  const { data } = useQuery(pollsQuery(authorId));
  if (!data?.length) return null;
  return (
    <section aria-label="Polls">
      <h2 className={heading}>
        <Vote className="size-5 text-primary" />
        Polls
      </h2>
      <PollGrid polls={data} />
    </section>
  );
}

export function PollGrid({ polls, manage = false }: { polls: Poll[]; manage?: boolean }) {
  return (
    <div className="mt-5 grid grid-cols-1 items-start gap-5 lg:grid-cols-2">
      {polls.map((poll) => (
        <PollCard key={poll.id} poll={poll} manage={manage} />
      ))}
    </div>
  );
}
