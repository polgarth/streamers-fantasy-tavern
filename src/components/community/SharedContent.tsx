import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Clapperboard, PlayCircle } from "lucide-react";
import heroImage from "@/assets/crystal-tavern-kingdom.jpg";
import { Avatar } from "@/components/community/Avatar";
import { latestContentQuery } from "@/lib/shared-content.functions";
import type { SharedContentWithAuthor } from "@/lib/shared-content";
import { formatDate } from "@/lib/format";
import { platformLabels } from "@/lib/streaming";
import { cn } from "@/lib/utils";

/** One shared clip or video: its preview, title and who shared it. Opens on its platform. */
export function SharedContentCard({
  item,
  showAuthor = true,
}: {
  item: SharedContentWithAuthor;
  showAuthor?: boolean;
}) {
  const platform = platformLabels[item.platform] ?? "Video";
  return (
    <article className="flex h-full min-w-0 flex-col overflow-hidden rounded-md border bg-card/40 transition-colors hover:border-primary/40">
      <a
        href={item.url}
        target="_blank"
        rel="noopener noreferrer nofollow"
        aria-label={`Watch "${item.title}" on ${platform}`}
        className="group relative block aspect-video overflow-hidden bg-secondary"
      >
        <img
          src={item.thumbnail_url ?? heroImage}
          alt=""
          loading="lazy"
          className={cn(
            "size-full object-cover transition group-hover:scale-105",
            !item.thumbnail_url && "opacity-40",
          )}
          onError={(event) => {
            event.currentTarget.src = heroImage;
            event.currentTarget.classList.add("opacity-40");
          }}
        />
        <span className="absolute left-2 top-2 rounded-sm bg-background/85 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wider">
          {platform}
        </span>
        <PlayCircle className="absolute inset-0 m-auto size-12 text-foreground/90 drop-shadow-lg transition group-hover:scale-110" />
      </a>
      <div className="flex flex-1 flex-col p-3">
        <a
          href={item.url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="line-clamp-2 break-words text-sm font-semibold leading-5 hover:text-primary"
        >
          {item.title}
        </a>
        {item.note && (
          <p className="mt-1 line-clamp-2 break-words text-xs leading-5 text-muted-foreground">
            {item.note}
          </p>
        )}
        <div className="mt-auto flex min-w-0 items-center gap-2 pt-3 text-xs text-muted-foreground">
          {showAuthor && item.author && (
            <Link
              to="/members/$username"
              params={{ username: item.author.username }}
              className="flex min-w-0 items-center gap-1.5 hover:text-primary"
            >
              <Avatar author={item.author} className="size-5 text-[0.55rem]" />
              <span className="truncate">{item.author.display_name}</span>
            </Link>
          )}
          <time className="ml-auto shrink-0" dateTime={item.created_at}>
            {formatDate(item.created_at)}
          </time>
        </div>
      </div>
    </article>
  );
}

/** Latest shared clips and videos, from everyone (home page) or one member (profile). */
export function LatestContent({
  profileId,
  title,
  limit = 6,
  className,
}: {
  profileId?: string;
  title: string;
  limit?: number;
  className?: string;
}) {
  const { data } = useQuery(latestContentQuery(profileId, limit));
  if (!data?.length) return null;
  return (
    <section aria-label={title} className={className}>
      <h2 className="flex items-center gap-2 font-editorial text-2xl font-bold">
        <Clapperboard className="size-5 text-primary" />
        {title}
      </h2>
      <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.map((item) => (
          <li key={item.id} className="min-w-0">
            <SharedContentCard item={item} showAuthor={!profileId} />
          </li>
        ))}
      </ul>
    </section>
  );
}
