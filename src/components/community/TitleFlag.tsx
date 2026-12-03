import type { CSSProperties } from "react";
import { Avatar } from "@/components/community/Avatar";
import { frameUrl, type FramePicture } from "@/lib/frames";
import type { Author } from "@/lib/community-types";
import { cn } from "@/lib/utils";

/**
 * A member's title on a flag. Uses the flag drawn for the frame they wear if it
 * has one (the middle stretches, so any title fits), otherwise a plain ribbon
 * in the frame's colour.
 */
export function TitleFlag({ title, frame, size = "sm", className }: { title: string | null | undefined; frame?: FramePicture | null | undefined; size?: "sm" | "lg"; className?: string }) {
  if (!title) return null;
  const flag = frame?.flag_path ? frameUrl(frame.flag_path) : null;
  const style = { "--flag-color": frame?.spark_color ?? "#b8862f", ...(flag ? { "--flag-image": `url("${flag}")` } : {}) } as CSSProperties;
  return <span className={cn("title-flag font-display", flag ? "title-flag-art" : "title-flag-plain", size === "lg" && "title-flag-lg", className)} style={style} title={`Title: ${title}`}>{title}</span>;
}

/** A large avatar with the member's title on a flag pinned under it (profiles, post authors). */
export function FlaggedAvatar({ author, className, wrapperClassName, sparkle = false }: { author: Author | undefined; className?: string; wrapperClassName?: string; sparkle?: boolean }) {
  const title = author?.shown_title?.name;
  return <span className={cn("relative inline-flex shrink-0 flex-col items-center", wrapperClassName)}>
    <Avatar author={author} sparkle={sparkle} {...(className ? { className } : {})} />
    {title && <TitleFlag title={title} frame={author?.frame?.frame} size="lg" className={cn("relative z-10", author?.frame?.frame ? "-mt-1" : "-mt-2.5")} />}
  </span>;
}
