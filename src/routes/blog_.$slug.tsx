import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Send } from "lucide-react";
import { toast } from "sonner";
import { createPostComment, postQuery } from "@/lib/community.functions";
import { seo } from "@/lib/seo";
import { authorName } from "@/lib/community-types";
import { coverImage } from "@/lib/content-assets";
import { errorMessage, formatDate } from "@/lib/format";
import { Avatar } from "@/components/community/Avatar";
import { ReportButton } from "@/components/community/ReportButton";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/blog_/$slug")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(postQuery(params.slug)),
  head: ({ match }) => seo(match.loaderData?.post.title ?? "Story unavailable", match.loaderData?.post.excerpt ?? "This Streemo story is unavailable."),
  component: PostPage,
});

function PostPage() {
  const { data } = useSuspenseQuery(postQuery(Route.useParams().slug));
  const { user } = useAuth();
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const queryClient = useQueryClient();
  async function submit() {
    setBusy(true);
    try {
      await createPostComment({ data: { postId: data.post.id, content: comment } });
      setComment(""); toast.success("Your comment has joined the conversation");
      await queryClient.invalidateQueries({ queryKey: ["post", data.post.slug] });
      await router.invalidate();
    } catch (error) { toast.error(errorMessage(error)); } finally { setBusy(false); }
  }
  return <article>
    <div className="section-shell py-8"><Link to="/blog" className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" />Back to stories</Link></div>
    <header className="section-shell max-w-5xl pb-10 text-center"><p className="eyebrow">{data.post.category?.name}</p><h1 className="display-title mt-5 text-4xl leading-tight sm:text-5xl lg:text-6xl">{data.post.title}</h1><p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-muted-foreground">{data.post.excerpt}</p><div className="mt-7 flex items-center justify-center gap-3 text-xs text-muted-foreground"><Avatar author={data.post.author} name={authorName(data.post.author)} className="size-8" /><span>{authorName(data.post.author)}</span><span>·</span><CalendarDays className="size-3.5" /><span>{formatDate(data.post.created_at)}</span></div></header>
    <div className="section-shell max-w-6xl"><img src={coverImage(data.post.cover_image_url)} alt="" width={1024} height={768} className="aspect-[16/8] w-full rounded-xl border object-cover" /></div>
    <div className="section-shell max-w-3xl py-12"><div className="prose-content">{data.post.content}</div><div className="mt-10 border-t pt-4"><ReportButton targetType="post" targetId={data.post.id} /></div></div>
    <section className="border-t bg-card/25"><div className="section-shell max-w-3xl py-12"><p className="eyebrow">Around the fire</p><h2 className="display-title mt-3 text-3xl">{data.comments.length} {data.comments.length === 1 ? "comment" : "comments"}</h2>
      <div className="mt-8">{user ? <div className="panel p-5"><label htmlFor="comment" className="form-label">Add your voice</label><textarea id="comment" className="form-field min-h-28" maxLength={3000} placeholder="Share your theory, memory or favorite moment…" value={comment} onChange={(event) => setComment(event.target.value)} /><Button className="mt-3" disabled={busy || !comment.trim()} onClick={() => void submit()}><Send />{busy ? "Posting…" : "Post comment"}</Button></div> : <div className="panel p-6 text-center"><p className="text-sm text-muted-foreground">Sign in to join this conversation.</p><Button asChild className="mt-4"><Link to="/auth">Sign in to comment</Link></Button></div>}</div>
      <div className="mt-8 space-y-6">{data.comments.map((item) => <div key={item.id} className="flex gap-4 border-b pb-6"><Avatar author={item.author} /><div className="min-w-0 flex-1"><div className="flex flex-wrap gap-2 text-xs"><span className="font-bold text-foreground">{authorName(item.author)}</span><span className="text-muted-foreground">{formatDate(item.created_at)}</span></div><p className="mt-2 whitespace-pre-line text-sm leading-6 text-foreground/85">{item.content}</p><ReportButton targetType="comment" targetId={item.id} /></div></div>)}</div>
    </div></section>
  </article>;
}
