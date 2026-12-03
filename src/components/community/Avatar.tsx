import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { avatarRing } from "@/lib/avatar-ring";
import { framePath, frameScale, frameUrl, type FramePicture } from "@/lib/frames";
import type { Author } from "@/lib/community-types";

// Where sparkles appear around a frame: angle in degrees, distance from the
// centre (share of the frame's width), delay and length of one cycle in seconds.
const sparks = [
  [-60, 0.44, 0, 3.4], [10, 0.46, 1.3, 4.1], [70, 0.43, 2.4, 3.7], [130, 0.45, 0.7, 4.4],
  [190, 0.44, 1.9, 3.2], [235, 0.46, 3.1, 4.6], [290, 0.42, 2.8, 3.9], [160, 0.47, 3.8, 4.2],
] as const;

/**
 * A member's picture, or their initials, with the ring for their role. If they
 * wear an avatar frame it is drawn over the picture. `sparkle` turns on the
 * frame's sparkles where the avatar is large enough to show them (profiles,
 * posts and replies), if the frame has them.
 */
export function Avatar({ author, name, className, sparkle = false }: { author?: Author | undefined; name?: string; className?: string; sparkle?: boolean }) {
  const displayName = name ?? author?.display_name ?? "The Crystal Tavern";
  const ring = avatarRing(author);
  const border = ring ? ring.className : "border border-primary/40";
  const title = ring?.label;
  const worn = author?.frame?.frame ? { ...author.frame, frame: author.frame.frame } : null;

  const picture = (extra?: string) => author?.avatar_url ? (
    <img src={author.avatar_url} alt="" title={worn ? undefined : title} className={cn("size-10 shrink-0 rounded-full object-cover", border, extra)} />
  ) : (
    <span title={worn ? undefined : title} className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-xs font-bold text-primary", border, extra)} aria-hidden="true">
      {initials(displayName)}
    </span>
  );
  if (!worn) return picture(className);

  const width = `${frameScale(worn.frame.hole) * 100}%`;
  return <span title={title} className={cn("relative inline-flex size-10 shrink-0 text-xs", className)}>
    {picture("size-full")}
    <img src={frameUrl(framePath(worn))} alt="" aria-hidden="true" loading="lazy" decoding="async" draggable={false} className="avatar-frame" style={{ width }} />
    {sparkle && worn.effects && <FrameSparks picture={worn.frame} width={width} />}
  </span>;
}

function FrameSparks({ picture, width }: { picture: FramePicture; width: string }) {
  return <span className="avatar-sparks" aria-hidden="true" style={{ width, "--spark": picture.spark_color } as CSSProperties}>
    {sparks.map(([angle, distance, delay, duration]) => {
      const radians = (angle * Math.PI) / 180;
      return <span key={angle} className="avatar-spark" style={{ left: `${50 + distance * 100 * Math.cos(radians)}%`, top: `${50 + distance * 100 * Math.sin(radians)}%`, animationDelay: `${delay}s`, animationDuration: `${duration}s` }} />;
    })}
  </span>;
}
