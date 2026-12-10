import type { CSSProperties } from "react";
import { Avatar } from "@/components/community/Avatar";
import { frameScale, frameUrl, type FramePicture } from "@/lib/frames";
import type { Author } from "@/lib/community-types";
import { cn } from "@/lib/utils";

/**
 * A member's title on a flag. Uses the flag drawn for the frame they wear if it
 * has one (the middle stretches, so any title fits), otherwise a plain ribbon
 * in the frame's colour.
 */
export function TitleFlag({
  title,
  frame,
  size = "sm",
  className,
}: {
  title: string | null | undefined;
  frame?: FramePicture | null | undefined;
  size?: "sm" | "lg";
  className?: string;
}) {
  if (!title) return null;
  const flag = frame?.flag_path ? frameUrl(frame.flag_path) : null;
  const style = {
    "--flag-color": frame?.spark_color ?? "#b8862f",
    ...(flag ? { "--flag-image": `url("${flag}")` } : {}),
  } as CSSProperties;
  return (
    <span
      className={cn(
        "title-flag font-display",
        flag ? "title-flag-art" : "title-flag-plain",
        size === "lg" && "title-flag-lg",
        className,
      )}
      style={style}
      title={`Title: ${title}`}
    >
      {title}
    </span>
  );
}

/**
 * A large avatar with the member's title on a flag under it (profiles, post
 * authors). A frame reaches out past the avatar, so the flag goes under the
 * frame's bottom edge rather than over its ornaments.
 */
export function FlaggedAvatar({
  author,
  className,
  wrapperClassName,
  sparkle = false,
}: {
  author: Author | undefined;
  className?: string;
  wrapperClassName?: string;
  sparkle?: boolean;
}) {
  const title = author?.shown_title?.name;
  const frame = author?.frame?.frame;
  // How far the frame reaches below the avatar, as a share of the avatar's width.
  const below = frame ? Math.max(0, (frameScale(frame.hole) - 1) / 2) : 0;
  return (
    <span className={cn("relative inline-flex shrink-0 flex-col items-center", wrapperClassName)}>
      <Avatar author={author} sparkle={sparkle} {...(className ? { className } : {})} />
      {title && below > 0 && (
        <span
          aria-hidden="true"
          className={cn("pointer-events-none block", className)}
          style={{ height: "auto", aspectRatio: `1 / ${below}` }}
        />
      )}
      {title && (
        <TitleFlag
          title={title}
          frame={frame}
          size="lg"
          className={cn("relative z-10", frame ? "-mt-2" : "-mt-2.5")}
        />
      )}
    </span>
  );
}
