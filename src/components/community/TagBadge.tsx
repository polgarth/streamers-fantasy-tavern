import { cn } from "@/lib/utils";
import { tagLogoUrl, type TagBadge as Tag } from "@/lib/tags";

/** The streamer's fan badge a member chose to show next to their name. */
export function TagBadge({ tag, className }: { tag: Tag | null | undefined; className?: string }) {
  if (!tag) return null;
  const logo = tagLogoUrl(tag.active_logo);
  return (
    <span
      title={`${tag.name} fan badge`}
      className={cn(
        "inline-flex max-w-40 items-center gap-1 rounded-full border border-crystal/40 bg-crystal/10 px-2 py-0.5 align-middle text-[0.7rem] font-semibold leading-4 text-crystal",
        className,
      )}
    >
      {logo && (
        <img
          src={logo}
          alt=""
          width={14}
          height={14}
          loading="lazy"
          className="size-3.5 shrink-0 rounded-full object-cover"
        />
      )}
      <span className="truncate">{tag.name}</span>
    </span>
  );
}
