import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CalendarDays, Heart } from "lucide-react";
import type { Post } from "@/lib/community-types";
import { authorName } from "@/lib/community-types";
import { coverImage } from "@/lib/content-assets";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { MemberName } from "@/components/community/MemberName";

export function PostCard({
  post,
  featured = false,
  compact = false,
}: {
  post: Post;
  featured?: boolean;
  compact?: boolean;
}) {
  if (compact)
    return (
      <article className="group flex flex-col overflow-hidden rounded-md border border-border/60 bg-card/35">
        <Link
          to="/blog/$slug"
          params={{ slug: post.slug }}
          className="block aspect-[16/9] overflow-hidden"
        >
          <img
            src={coverImage(post.cover_image_url)}
            alt=""
            loading="lazy"
            width={1024}
            height={768}
            className="size-full object-cover transition duration-500 group-hover:scale-105"
          />
        </Link>
        <div className="flex flex-1 flex-col p-3.5">
          <p className="text-[0.65rem] text-muted-foreground">
            {formatDate(post.published_at ?? post.created_at)}
          </p>
          <h3 className="mt-2 font-editorial text-lg font-bold leading-[1.2]">
            <Link to="/blog/$slug" params={{ slug: post.slug }} className="hover:text-primary">
              {post.title}
            </Link>
          </h3>
          <p className="mb-4 mt-2 line-clamp-3 text-xs leading-5 text-muted-foreground">
            {post.excerpt}
          </p>
          <span className="mt-auto w-fit rounded-full bg-secondary px-2.5 py-1 text-[0.6rem] text-secondary-foreground">
            {post.category?.name ?? "Fantasy"}
          </span>
        </div>
      </article>
    );
  return (
    <article className={cn("group panel overflow-hidden", featured && "grid md:grid-cols-2")}>
      <Link
        to="/blog/$slug"
        params={{ slug: post.slug }}
        className={cn(
          "relative block overflow-hidden",
          featured ? "aspect-video self-center" : "aspect-video",
        )}
      >
        <img
          src={coverImage(post.cover_image_url)}
          alt=""
          loading="lazy"
          width={1024}
          height={768}
          className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-105"
        />
        <span className="absolute left-4 top-4 rounded-full border border-primary/30 bg-background/80 px-3 py-1 text-[0.65rem] font-bold uppercase tracking-widest text-primary backdrop-blur">
          {post.category?.name ?? "Fantasy"}
        </span>
      </Link>
      <div className={cn("flex flex-col p-6", featured && "justify-center p-8 lg:p-12")}>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <CalendarDays className="size-3.5 text-primary" />
          {formatDate(post.published_at ?? post.created_at)}
          <span>·</span>
          <MemberName username={post.author?.username}>{authorName(post.author)}</MemberName>
          {(post.likes ?? 0) > 0 && (
            <>
              <span>·</span>
              <span className="inline-flex items-center gap-1 text-rose-400" title="Likes">
                <Heart className="size-3.5 fill-current" />
                {post.likes}
              </span>
            </>
          )}
        </div>
        <h2 className={cn("display-title mt-4 leading-tight", featured ? "text-3xl" : "text-xl")}>
          <Link
            to="/blog/$slug"
            params={{ slug: post.slug }}
            className="transition group-hover:text-primary"
          >
            {post.title}
          </Link>
        </h2>
        <p className="mt-4 line-clamp-3 text-sm leading-6 text-muted-foreground">{post.excerpt}</p>
        <Link
          to="/blog/$slug"
          params={{ slug: post.slug }}
          className="mt-6 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary"
        >
          Read the story{" "}
          <ArrowUpRight className="size-4 transition group-hover:translate-x-1 group-hover:-translate-y-1" />
        </Link>
      </div>
    </article>
  );
}
