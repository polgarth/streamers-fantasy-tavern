import { PlayCircle, Users } from "lucide-react";
import heroImage from "@/assets/crystal-tavern-kingdom.jpg";
import { Avatar } from "@/components/community/Avatar";
import type { Profile } from "@/lib/community-types";
import { cn } from "@/lib/utils";
import { detectPlatform, platformLabels, streamThumbnail } from "@/lib/streaming";

/**
 * The picture in a live card: the stream's own preview from Twitch or YouTube
 * when the platform publishes one, otherwise the streamer's avatar over the
 * Tavern artwork. Clicking opens the stream on its platform.
 */
export function StreamPreview({
  profile,
  className,
}: {
  profile: Pick<Profile, "display_name" | "username" | "avatar_url" | "stream_url" | "stream"> &
    Parameters<typeof Avatar>[0]["author"];
  className?: string;
}) {
  const url = profile.stream_url ?? undefined;
  const platform = url ? platformLabels[detectPlatform(url)] : null;
  const stream = profile.stream ?? null;
  // The platform's own description of the stream (connected channels), else a guess from the link.
  const thumbnail = stream?.thumbnail_url ?? (url ? streamThumbnail(url) : null);
  const details = [
    stream?.game,
    stream?.viewers != null ? viewerCount(stream.viewers) : null,
  ].filter(Boolean);
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label={`Watch ${profile.display_name}${platform ? ` on ${platform}` : ""}`}
      className={cn("group relative block aspect-video overflow-hidden bg-secondary", className)}
    >
      {thumbnail ? (
        <img
          src={thumbnail}
          alt={`${profile.display_name}'s stream preview`}
          loading="lazy"
          className="size-full object-cover transition group-hover:scale-105"
          onError={(event) => {
            event.currentTarget.src = heroImage;
          }}
        />
      ) : (
        <span className="relative grid size-full place-items-center">
          <img
            src={heroImage}
            alt=""
            loading="lazy"
            className="absolute inset-0 size-full object-cover opacity-40"
          />
          <Avatar author={profile} className="relative size-16 text-xl" />
        </span>
      )}
      <span className="absolute left-2 top-2 rounded-sm bg-destructive px-2 py-1 text-[0.65rem] font-bold text-destructive-foreground">
        LIVE
      </span>
      {platform && (
        <span className="absolute right-2 top-2 rounded-sm bg-background/85 px-2 py-1 text-[0.65rem] font-bold">
          {platform}
        </span>
      )}
      {stream?.title || details.length ? (
        <span className="absolute inset-x-0 bottom-0 grid gap-0.5 bg-gradient-to-t from-background/95 via-background/70 to-transparent px-3 pb-2 pt-8 text-left">
          {stream?.title && (
            <span className="truncate text-xs font-semibold text-foreground">{stream.title}</span>
          )}
          {details.length > 0 && (
            <span className="flex min-w-0 items-center gap-1 truncate text-[0.7rem] text-muted-foreground">
              {stream?.viewers != null && <Users className="size-3 shrink-0" />}
              {details.join(" · ")}
            </span>
          )}
        </span>
      ) : (
        <PlayCircle className="absolute bottom-3 right-3 size-8 text-foreground opacity-0 transition group-hover:opacity-100" />
      )}
    </a>
  );
}

function viewerCount(viewers: number) {
  return `${new Intl.NumberFormat("en", { notation: "compact" }).format(viewers)} ${viewers === 1 ? "viewer" : "viewers"}`;
}
