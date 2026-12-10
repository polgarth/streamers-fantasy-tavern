import { PlayCircle } from "lucide-react";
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
  profile: Pick<Profile, "display_name" | "username" | "avatar_url" | "stream_url"> &
    Parameters<typeof Avatar>[0]["author"];
  className?: string;
}) {
  const url = profile.stream_url ?? undefined;
  const platform = url ? platformLabels[detectPlatform(url)] : null;
  const thumbnail = url ? streamThumbnail(url) : null;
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
      <PlayCircle className="absolute bottom-3 right-3 size-8 text-foreground opacity-0 transition group-hover:opacity-100" />
    </a>
  );
}
