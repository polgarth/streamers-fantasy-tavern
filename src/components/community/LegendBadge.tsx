import { Crown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Gold "Legend" badge next to a member's name: they have the yearly plan (and show the badge). */
export function LegendBadge({
  on,
  className,
}: {
  on: boolean | null | undefined;
  className?: string;
}) {
  if (!on) return null;
  return (
    <span
      title="Legend: supports the Tavern with the yearly plan"
      className={cn(
        "legend-badge inline-flex items-center gap-1 rounded-full border px-2 py-0.5 align-middle text-[0.7rem] font-semibold leading-4",
        className,
      )}
    >
      <Crown className="size-3 shrink-0" aria-hidden="true" />
      Legend
    </span>
  );
}
