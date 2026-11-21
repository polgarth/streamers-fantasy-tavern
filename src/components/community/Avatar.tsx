import { cn } from "@/lib/utils";
import { initials } from "@/lib/format";
import type { Author } from "@/lib/community-types";

export function Avatar({ author, name, className }: { author?: Author | undefined; name?: string; className?: string }) {
  const displayName = name ?? author?.display_name ?? "The Crystal Tavern";
  return author?.avatar_url ? (
    <img src={author.avatar_url} alt="" className={cn("size-10 rounded-full border border-primary/40 object-cover", className)} />
  ) : (
    <span className={cn("inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-secondary font-display text-xs font-bold text-primary", className)} aria-hidden="true">
      {initials(displayName)}
    </span>
  );
}
