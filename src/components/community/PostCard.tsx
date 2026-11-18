import { Link } from "@tanstack/react-router";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import type { Post } from "@/lib/community-types";
import { authorName } from "@/lib/community-types";
import { coverImage } from "@/lib/content-assets";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PostCard({ post, featured = false }: { post: Post; featured?: boolean }) {
  return <article className={cn("group panel overflow-hidden", featured && "grid md:grid-cols-2")}>
    <Link to="/blog/$slug" params={{ slug: post.slug }} className={cn("relative block overflow-hidden", featured ? "min-h-72" : "aspect-[4/3]")}>
      <img src={coverImage(post.cover_image_url)} alt="" loading="lazy" width={1024} height={768} className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-105" />
      <span className="absolute left-4 top-4 rounded-full border border-primary/30 bg-background/80 px-3 py-1 text-[0.65rem] font-bold uppercase tracking-widest text-primary backdrop-blur">{post.category?.name ?? "Fantasy"}</span>
    </Link>
    <div className={cn("flex flex-col p-6", featured && "justify-center p-8 lg:p-12")}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarDays className="size-3.5 text-primary" />{formatDate(post.created_at)}<span>·</span><span>{authorName(post.author)}</span></div>
      <h2 className={cn("display-title mt-4 leading-tight", featured ? "text-3xl" : "text-xl")}><Link to="/blog/$slug" params={{ slug: post.slug }} className="transition group-hover:text-primary">{post.title}</Link></h2>
      <p className="mt-4 line-clamp-3 text-sm leading-6 text-muted-foreground">{post.excerpt}</p>
      <Link to="/blog/$slug" params={{ slug: post.slug }} className="mt-6 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-primary">Read the story <ArrowUpRight className="size-4 transition group-hover:translate-x-1 group-hover:-translate-y-1" /></Link>
    </div>
  </article>;
}
