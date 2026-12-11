import { Link } from "@tanstack/react-router";
import { ArrowUpDown, Lock, MessageSquare, Pin } from "lucide-react";
import type { Thread } from "@/lib/community-types";
import { authorName } from "@/lib/community-types";
import { TagBadge } from "@/components/community/TagBadge";
import { LegendBadge } from "@/components/community/LegendBadge";
import { formatDate, formatScore } from "@/lib/format";
import { Avatar } from "@/components/community/Avatar";
import { cn } from "@/lib/utils";
import { MemberName } from "@/components/community/MemberName";

export function ThreadRow({ thread }: { thread: Thread }) {
  return (
    <article className="group flex gap-4 border-b py-6 last:border-0">
      <Avatar author={thread.author} name={authorName(thread.author, thread.author_deleted)} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2 text-[0.65rem] font-bold uppercase tracking-wider text-primary">
          {thread.is_pinned && (
            <span className="inline-flex items-center gap-1">
              <Pin className="size-3" />
              Pinned
            </span>
          )}
          {thread.is_locked && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="size-3" />
              Locked
            </span>
          )}
          <span className="text-muted-foreground">{thread.category?.name}</span>
        </div>
        <h2 className="mt-2 font-display text-lg font-semibold leading-snug">
          <Link
            to="/forum/$slug"
            params={{ slug: thread.slug }}
            className="transition group-hover:text-primary"
          >
            {thread.title}
          </Link>
        </h2>
        <p className="mt-2 line-clamp-2 text-sm leading-6 text-muted-foreground">{thread.body}</p>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            By{" "}
            <MemberName username={thread.author?.username} deleted={thread.author_deleted}>
              {authorName(thread.author, thread.author_deleted)}
            </MemberName>
            {!thread.author_deleted && (
              <>
                <TagBadge tag={thread.author?.shown_tag} />
                <LegendBadge on={thread.author?.legend} />
              </>
            )}
          </span>
          <span>{formatDate(thread.updated_at)}</span>
          <span className="inline-flex items-center gap-1">
            <MessageSquare className="size-3.5" />
            {thread.replies?.[0]?.count ?? 0} replies
          </span>
          <span
            className={cn(
              "inline-flex items-center gap-1 tabular-nums",
              (thread.score ?? 0) > 0 && "text-primary",
              (thread.score ?? 0) < 0 && "text-destructive",
            )}
            title="Votes"
          >
            <ArrowUpDown className="size-3.5" />
            {formatScore(thread.score ?? 0)}
          </span>
        </div>
      </div>
    </article>
  );
}
