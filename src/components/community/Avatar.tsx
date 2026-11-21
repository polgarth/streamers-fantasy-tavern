import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import { avatarRing } from "@/lib/avatar-ring";
import type { Author } from "@/lib/community-types";

export function Avatar({ author, name, className }: { author?: Author | undefined; name?: string; className?: string }) {
  const displayName = name ?? author?.display_name ?? "The Crystal Tavern";
  const ring = avatarRing(author);
  const border = ring ? ring.className : "border border-primary/40";
  const title = ring?.label;
  return author?.avatar_url ? (
    <img src={author.avatar_url} alt="" title={title} className={cn("size-10 shrink-0 rounded-full object-cover", border, className)} />
  ) : (
    <span title={title} className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-xs font-bold text-primary", border, className)} aria-hidden="true">
      {initials(displayName)}
    </span>
  );
}
