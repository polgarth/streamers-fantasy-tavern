import { useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Archive, ArchiveRestore, ArrowLeft, Lock, Pin, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createThreadReply, threadQuery } from "@/lib/content.functions";
import { archiveThread, deleteThread, moderateThread } from "@/lib/moderation.functions";
import { absoluteUrl, breadcrumbs, seo } from "@/lib/seo";
import { authorName } from "@/lib/community-types";
import { TagBadge } from "@/components/community/TagBadge";
import { LegendBadge } from "@/components/community/LegendBadge";
import { errorMessage, formatDate } from "@/lib/format";
import { Avatar } from "@/components/community/Avatar";
import { TitleFlag } from "@/components/community/TitleFlag";
import { ReportButton } from "@/components/community/ReportButton";
import { ReplyVotes, ThreadVotes } from "@/components/community/Votes";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { MemberName } from "@/components/community/MemberName";

export const Route = createFileRoute("/forum_/$slug")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(threadQuery(params.slug)),
  head: ({ match }) => {
    const data = match.loaderData;
    if (!data)
      return seo("Discussion unavailable", "This Crystal Tavern discussion is unavailable.", {
        noindex: true,
      });
    const { thread, replies } = data;
    const path = `/forum/${thread.slug}`;
    return seo(thread.title, thread.body.replace(/\s+/g, " "), {
      path,
      noindex: thread.status === "archived",
      type: "article",
      jsonLd: [
        {
          "@type": "DiscussionForumPosting",
          headline: thread.title,
          text: thread.body.slice(0, 2000),
          url: absoluteUrl(path),
          datePublished: thread.created_at,
          dateModified: thread.updated_at,
          author: thread.author
            ? {
                "@type": "Person",
                name: thread.author.display_name,
                url: absoluteUrl(`/members/${thread.author.username}`),
              }
            : thread.author_deleted
              ? { "@type": "Person", name: "Deleted member" }
              : { "@type": "Organization", name: "The Crystal Tavern" },
          commentCount: replies.length,
          comment: replies.slice(0, 20).map((reply) => ({
            "@type": "Comment",
            text: reply.content.slice(0, 1000),
            datePublished: reply.created_at,
            author: {
              "@type": "Person",
              name: reply.author?.display_name ?? "Crystal Tavern member",
              ...(reply.author ? { url: absoluteUrl(`/members/${reply.author.username}`) } : {}),
            },
          })),
        },
        breadcrumbs([
          { name: "Forum", path: "/forum" },
          ...(thread.category ? [{ name: thread.category.name, path: "/forum" }] : []),
          { name: thread.title, path },
        ]),
      ],
    });
  },
  component: ThreadPage,
});

function ThreadPage() {
  const { data } = useSuspenseQuery(threadQuery(Route.useParams().slug));
  const { user, role } = useAuth();
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const queryClient = useQueryClient();
  const router = useRouter();
  async function submit() {
    setBusy(true);
    try {
      await createThreadReply({ data: { threadId: data.thread.id, content: reply } });
      setReply("");
      toast.success("Reply posted");
      await queryClient.invalidateQueries({ queryKey: ["thread", data.thread.slug] });
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  const navigate = useNavigate();
  const archived = data.thread.status === "archived";
  async function setArchived(value: boolean) {
    try {
      await archiveThread({ data: { id: data.thread.id, archived: value } });
      toast.success(value ? "Discussion archived" : "Discussion restored");
      await queryClient.invalidateQueries({ queryKey: ["thread", data.thread.slug] });
      await queryClient.invalidateQueries({ queryKey: ["forum"] });
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  async function remove() {
    if (!window.confirm("Delete this discussion with all its replies? This can't be undone."))
      return;
    try {
      await deleteThread({ data: { id: data.thread.id } });
      toast.success("Discussion deleted");
      await queryClient.invalidateQueries({ queryKey: ["forum"] });
      await navigate({ to: "/forum" });
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  async function updateModeration(isPinned: boolean, isLocked: boolean) {
    try {
      await moderateThread({ data: { id: data.thread.id, isPinned, isLocked } });
      toast.success("Discussion moderation updated");
      await queryClient.invalidateQueries({ queryKey: ["thread", data.thread.slug] });
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }
  return (
    <div className="section-shell max-w-5xl py-10 sm:py-14">
      <Link
        to="/forum"
        className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        Back to the tavern
      </Link>
      <header className="mt-8 border-b pb-8">
        <div className="flex flex-wrap items-center gap-3 text-xs font-bold uppercase tracking-wider text-primary">
          {data.thread.is_pinned && (
            <span className="inline-flex items-center gap-1">
              <Pin className="size-3.5" />
              Pinned
            </span>
          )}
          {archived && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Archive className="size-3.5" />
              Archived
            </span>
          )}
          {data.thread.is_locked && (
            <span className="inline-flex items-center gap-1 text-muted-foreground">
              <Lock className="size-3.5" />
              Locked
            </span>
          )}
          <span>{data.thread.category?.name}</span>
        </div>
        <h1 className="display-title mt-4 text-3xl leading-tight sm:text-5xl">
          {data.thread.title}
        </h1>
        {(role === "moderator" || role === "admin") && (
          <div className="mt-5 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void updateModeration(!data.thread.is_pinned, data.thread.is_locked)}
            >
              <Pin />
              {data.thread.is_pinned ? "Unpin" : "Pin discussion"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => void updateModeration(data.thread.is_pinned, !data.thread.is_locked)}
            >
              <Lock />
              {data.thread.is_locked ? "Unlock" : "Lock discussion"}
            </Button>
            <Button size="sm" variant="outline" onClick={() => void setArchived(!archived)}>
              {archived ? <ArchiveRestore /> : <Archive />}
              {archived ? "Restore from archive" : "Archive"}
            </Button>
            {role === "admin" && (
              <Button size="sm" variant="destructive" onClick={() => void remove()}>
                <Trash2 />
                Delete
              </Button>
            )}
          </div>
        )}
      </header>
      <article className="flex gap-4 border-b py-8">
        <Avatar
          author={data.thread.author}
          name={authorName(data.thread.author, data.thread.author_deleted)}
          sparkle
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-2 text-xs">
            <MemberName
              username={data.thread.author?.username}
              deleted={data.thread.author_deleted}
              className="font-bold"
            >
              {authorName(data.thread.author, data.thread.author_deleted)}
            </MemberName>
            {!data.thread.author_deleted && (
              <>
                <TagBadge tag={data.thread.author?.shown_tag} />
                <LegendBadge on={data.thread.author?.legend} />
                <TitleFlag
                  title={data.thread.author?.shown_title?.name}
                  frame={data.thread.author?.frame?.frame}
                />
              </>
            )}
            <time dateTime={data.thread.created_at} className="text-muted-foreground">
              {formatDate(data.thread.created_at)}
            </time>
          </div>
          <div className="prose-content mt-4">{data.thread.body}</div>
          <div className="mt-5 flex flex-wrap items-start gap-4">
            <ThreadVotes
              threadId={data.thread.id}
              authorId={data.thread.author_id}
              score={data.thread.score ?? 0}
              closed={archived}
            />
            <div className="pt-1.5 [&>div]:mt-0">
              <ReportButton targetType="thread" targetId={data.thread.id} />
            </div>
          </div>
        </div>
      </article>
      <section className="py-8">
        <h2 className="font-display text-xl font-semibold">
          {data.replies.length} {data.replies.length === 1 ? "reply" : "replies"}
        </h2>
        <div className="mt-4">
          {data.replies.map((item) => (
            <article key={item.id} className="flex gap-4 border-b py-7">
              <Avatar author={item.author} sparkle />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap gap-2 text-xs">
                  <MemberName username={item.author?.username} className="font-bold">
                    {authorName(item.author)}
                  </MemberName>
                  <TagBadge tag={item.author?.shown_tag} />
                  <LegendBadge on={item.author?.legend} />
                  <TitleFlag
                    title={item.author?.shown_title?.name}
                    frame={item.author?.frame?.frame}
                  />
                  <span className="text-muted-foreground">{formatDate(item.created_at)}</span>
                </div>
                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-foreground/85">
                  {item.content}
                </p>
                <div className="mt-4 flex flex-wrap items-start gap-4">
                  <ReplyVotes
                    threadId={data.thread.id}
                    replyId={item.id}
                    authorId={item.author_id}
                    score={item.score ?? 0}
                    closed={archived}
                  />
                  <div className="pt-1.5 [&>div]:mt-0">
                    <ReportButton targetType="reply" targetId={item.id} />
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
        <div className="mt-8">
          {archived ? (
            <div className="panel p-6 text-center text-sm text-muted-foreground">
              <Archive className="mx-auto mb-2 text-primary" />
              This discussion is archived. You can read it, but it's closed for replies and votes.
            </div>
          ) : data.thread.is_locked ? (
            <div className="panel p-6 text-center text-sm text-muted-foreground">
              <Lock className="mx-auto mb-2 text-primary" />
              This discussion is locked by the moderation team.
            </div>
          ) : user ? (
            <div className="panel p-5">
              <label htmlFor="reply" className="form-label">
                Your reply
              </label>
              <textarea
                id="reply"
                className="form-field min-h-32"
                maxLength={5000}
                placeholder="Add something useful to the adventure…"
                value={reply}
                onChange={(event) => setReply(event.target.value)}
              />
              <Button
                className="mt-3"
                disabled={busy || !reply.trim()}
                onClick={() => void submit()}
              >
                <Send />
                {busy ? "Posting…" : "Post reply"}
              </Button>
            </div>
          ) : (
            <div className="panel p-6 text-center">
              <p className="text-sm text-muted-foreground">
                Join the fellowship to add your reply.
              </p>
              <Button asChild className="mt-4">
                <Link to="/auth">Sign in to reply</Link>
              </Button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
