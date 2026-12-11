import { useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, Send } from "lucide-react";
import { toast } from "sonner";
import { createPostComment, postQuery } from "@/lib/content.functions";
import { absoluteUrl, breadcrumbs, organizationJsonLd, seo } from "@/lib/seo";
import { findGameHub } from "@/lib/games";
import { platformLabels } from "@/lib/streaming";
import { PostCard } from "@/components/community/PostCard";
import { authorName } from "@/lib/community-types";
import { TagBadge } from "@/components/community/TagBadge";
import { LegendBadge } from "@/components/community/LegendBadge";
import { coverImage } from "@/lib/content-assets";
import { errorMessage, formatDate } from "@/lib/format";
import { Avatar } from "@/components/community/Avatar";
import { FlaggedAvatar, TitleFlag } from "@/components/community/TitleFlag";
import { ReportButton } from "@/components/community/ReportButton";
import { LikeButton } from "@/components/community/Votes";
import { useAuth } from "@/components/auth-provider";
import { Button } from "@/components/ui/button";
import { MemberName } from "@/components/community/MemberName";
import { RichText } from "@/components/community/RichText";

export const Route = createFileRoute("/blog_/$slug")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(postQuery(params.slug)),
  head: ({ match }) => {
    const post = match.loaderData?.post;
    if (!post)
      return seo("Story unavailable", "This Crystal Tavern story is unavailable.", {
        noindex: true,
      });
    const path = `/blog/${post.slug}`;
    const image = absoluteUrl(coverImage(post.cover_image_url));
    const hub = post.category ? findGameHub(post.category.slug) : null;
    const author = post.author
      ? {
          "@type": "Person",
          name: post.author.display_name,
          url: absoluteUrl(`/members/${post.author.username}`),
          sameAs: post.author.stream_links?.map((link) => link.url) ?? [],
        }
      : organizationJsonLd;
    return seo(post.title, post.excerpt, {
      path,
      type: "article",
      image,
      imageAlt: post.title,
      publishedTime: post.published_at,
      modifiedTime: post.updated_at ?? post.published_at,
      jsonLd: [
        {
          "@type": "BlogPosting",
          headline: post.title,
          description: post.excerpt,
          image: [image],
          datePublished: post.published_at,
          dateModified: post.updated_at ?? post.published_at,
          author,
          publisher: organizationJsonLd,
          mainEntityOfPage: absoluteUrl(path),
          articleSection: post.category?.name,
          ...(hub ? { about: { "@type": "VideoGameSeries", name: hub.name } } : {}),
          wordCount: post.content.split(/\s+/).filter(Boolean).length,
        },
        breadcrumbs([
          { name: "Home", path: "/" },
          hub ? { name: hub.name, path: `/games/${hub.slug}` } : { name: "Blog", path: "/blog" },
          { name: post.title, path },
        ]),
      ],
    });
  },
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
      setComment("");
      toast.success("Your comment has joined the conversation");
      await queryClient.invalidateQueries({ queryKey: ["post", data.post.slug] });
      await router.invalidate();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }
  const hub = data.post.category ? findGameHub(data.post.category.slug) : null;
  const author = data.post.author;
  return (
    <article>
      <div className="section-shell py-8">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground"
        >
          <Link to="/blog" className="inline-flex items-center gap-2 hover:text-primary">
            <ArrowLeft className="size-4" />
            Blog
          </Link>
          {hub && (
            <>
              <span>/</span>
              <Link to="/games/$slug" params={{ slug: hub.slug }} className="hover:text-primary">
                {hub.name}
              </Link>
            </>
          )}
        </nav>
      </div>
      <header className="section-shell max-w-5xl pb-10 text-center">
        <p className="eyebrow">{data.post.category?.name}</p>
        <h1 className="display-title mt-5 text-4xl leading-tight sm:text-5xl lg:text-6xl">
          {data.post.title}
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-base leading-7 text-muted-foreground">
          {data.post.excerpt}
        </p>
        <div className="mt-7 flex items-center justify-center gap-3 text-xs text-muted-foreground">
          <Avatar author={author} name={authorName(author)} className="size-8" />
          {author ? (
            <Link
              to="/members/$username"
              params={{ username: author.username }}
              rel="author"
              className="hover:text-primary"
            >
              {authorName(author)}
            </Link>
          ) : (
            <span>{authorName(author)}</span>
          )}
          <TagBadge tag={author?.shown_tag} />
          <LegendBadge on={author?.legend} />
          <span>·</span>
          <CalendarDays className="size-3.5" />
          <time dateTime={data.post.published_at ?? data.post.created_at}>
            {formatDate(data.post.published_at ?? data.post.created_at)}
          </time>
        </div>
      </header>
      <div className="section-shell max-w-6xl">
        <img
          src={coverImage(data.post.cover_image_url)}
          alt={data.post.title}
          width={1024}
          height={768}
          fetchPriority="high"
          className="aspect-video w-full rounded-xl border object-cover"
        />
      </div>
      <div className="section-shell max-w-3xl py-12">
        <RichText text={data.post.content} />
        <div className="mt-10 flex flex-wrap items-start justify-between gap-4 border-t pt-5">
          <LikeButton
            postId={data.post.id}
            authorId={data.post.author_id}
            likes={data.post.likes ?? 0}
          />
          <div className="pt-1.5 [&>div]:mt-0">
            <ReportButton targetType="post" targetId={data.post.id} />
          </div>
        </div>
        {author && (
          <aside
            aria-label="About the author"
            className="panel mt-10 flex flex-col gap-5 p-6 sm:flex-row sm:items-start"
          >
            <FlaggedAvatar author={author} sparkle className="size-16 text-lg" />
            <div className="min-w-0 flex-1">
              <p className="eyebrow">Written by</p>
              <Link
                to="/members/$username"
                params={{ username: author.username }}
                rel="author"
                className="mt-2 block font-display text-xl font-semibold hover:text-primary"
              >
                {author.display_name}
              </Link>
              {author.bio && (
                <p className="mt-2 text-sm leading-6 text-muted-foreground">{author.bio}</p>
              )}
              {author.stream_links && author.stream_links.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {author.stream_links.map((link) => (
                    <Button key={link.id} asChild size="sm" variant="outline">
                      <a href={link.url} target="_blank" rel="noopener me">
                        Watch on {platformLabels[link.platform]}
                      </a>
                    </Button>
                  ))}
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
      {data.related.length > 0 && (
        <section className="border-t">
          <div className="section-shell py-12">
            <h2 className="display-title text-2xl">
              More {hub ? `${hub.shortName} stories` : "stories"}
            </h2>
            <div className="mt-6 grid gap-6 md:grid-cols-3">
              {data.related.map((post) => (
                <PostCard key={post.id} post={post} />
              ))}
            </div>
          </div>
        </section>
      )}
      <section className="border-t bg-card/25">
        <div className="section-shell max-w-3xl py-12">
          <p className="eyebrow">Around the fire</p>
          <h2 className="display-title mt-3 text-3xl">
            {data.comments.length} {data.comments.length === 1 ? "comment" : "comments"}
          </h2>
          <div className="mt-8">
            {user ? (
              <div className="panel p-5">
                <label htmlFor="comment" className="form-label">
                  Add your voice
                </label>
                <textarea
                  id="comment"
                  className="form-field min-h-28"
                  maxLength={3000}
                  placeholder="Share your theory, memory or favorite moment…"
                  value={comment}
                  onChange={(event) => setComment(event.target.value)}
                />
                <Button
                  className="mt-3"
                  disabled={busy || !comment.trim()}
                  onClick={() => void submit()}
                >
                  <Send />
                  {busy ? "Posting…" : "Post comment"}
                </Button>
              </div>
            ) : (
              <div className="panel p-6 text-center">
                <p className="text-sm text-muted-foreground">Sign in to join this conversation.</p>
                <Button asChild className="mt-4">
                  <Link to="/auth">Sign in to comment</Link>
                </Button>
              </div>
            )}
          </div>
          <div className="mt-8 space-y-6">
            {data.comments.map((item) => (
              <div key={item.id} className="flex gap-4 border-b pb-6">
                <Avatar author={item.author} sparkle />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap gap-2 text-xs">
                    <MemberName
                      username={item.author?.username}
                      className="font-bold text-foreground"
                    >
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
                  <p className="mt-2 whitespace-pre-line text-sm leading-6 text-foreground/85">
                    {item.content}
                  </p>
                  <ReportButton targetType="comment" targetId={item.id} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </article>
  );
}
